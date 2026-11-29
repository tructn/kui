# KUI's runtime client for Python functions, run as `python3 -u -c <this file> <handler>` from the function's
# folder. AWS's awslambdaric can't stand in: it has no macOS build, and its init errors go to an
# AWS_LAMBDA_RUNTIME_API without the path the Lambda Test Tool's `host:port/<function>` has.
import http.client
import importlib
import json
import os
import sys
import time
import traceback
from urllib.parse import quote

authority, _, prefix = os.environ.get("AWS_LAMBDA_RUNTIME_API", "").partition("/")
BASE = ("/" + prefix if prefix else "") + "/2018-06-01/runtime"


def call(method, route, body=None, headers=None):
    connection = http.client.HTTPConnection(authority)
    try:
        connection.request(method, BASE + route, body=body, headers=headers or {})
        response = connection.getresponse()
        return response, response.read()
    finally:
        connection.close()


def error_body(error):
    return json.dumps(
        {
            "errorType": type(error).__name__,
            "errorMessage": str(error),
            "stackTrace": traceback.format_tb(error.__traceback__),
        }
    ).encode()


class Context:
    def __init__(self, request_id, deadline_ms, arn):
        self.aws_request_id = request_id
        self.function_name = os.environ.get("AWS_LAMBDA_FUNCTION_NAME", "")
        self.invoked_function_arn = arn
        self._deadline_ms = deadline_ms

    def get_remaining_time_in_millis(self):
        return max(0, self._deadline_ms - int(time.time() * 1000))


def load(spec):
    module_name, _, name = spec.rpartition(".")
    if not module_name:
        raise ValueError(
            f'The handler "{spec}" isn\'t module.function, like lambda_function.lambda_handler'
        )
    sys.path.insert(0, os.getcwd())
    handler = getattr(
        importlib.import_module(module_name.replace("/", ".")), name, None
    )
    if not callable(handler):
        raise AttributeError(f"{module_name} has no function named {name}")
    return handler


try:
    handler = load(sys.argv[1] if len(sys.argv) > 1 else "")
except Exception as error:
    traceback.print_exc()
    try:
        call(
            "POST",
            "/init/error",
            error_body(error),
            {"Lambda-Runtime-Function-Error-Type": "Runtime.ImportModuleError"},
        )
    except OSError:
        pass
    sys.exit(1)

while True:
    response, body = call("GET", "/invocation/next")
    if response.status != 200:
        raise RuntimeError(
            f"Asked for the next event, the runtime API answered {response.status}"
        )
    request_id = response.getheader("Lambda-Runtime-Aws-Request-Id", "")
    context = Context(
        request_id,
        int(response.getheader("Lambda-Runtime-Deadline-Ms", "0")),
        response.getheader("Lambda-Runtime-Invoked-Function-Arn", ""),
    )
    route = "/invocation/" + quote(request_id, safe="")
    try:
        result = json.dumps(handler(json.loads(body), context)).encode()
        call("POST", route + "/response", result, {"Content-Type": "application/json"})
    except Exception as error:
        traceback.print_exc()
        call(
            "POST",
            route + "/error",
            error_body(error),
            {"Lambda-Runtime-Function-Error-Type": "Unhandled"},
        )
