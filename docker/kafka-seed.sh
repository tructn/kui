#!/usr/bin/env bash
# Creates demo data:
#   demo.orders     50 flat JSON orders; consumer group `demo-billing` has read 30 (so it shows lag)
#   demo.customers  compacted, 7 customers
#   demo.events     60 nested, mixed-shape events with headers, for trying the message query
#   demo.analytics  40 tracking events whose `properties` is JSON written as a string
#   demo.catalog    30 wide product documents: dynamic-key maps, arrays of arrays, mixed arrays, edge-case numbers
#   demo.webhooks   40 webhook envelopes whose payload is JSON encoded 2-3 levels deep, base64 or NDJSON
#   demo.untrusted  6 messages carrying HTML/script payloads in keys, values, JSON keys and headers (e2e: they must render inert)
# For Data viz charts (trends, breakdowns, an incident to find), all with fixed dates in late 2026:
#   demo.sales      2,000 orders, Sep-Nov: growth, weekend dips, a Black Friday spike
#   demo.pageviews  3,000 page views over one week: daily rhythm, hot pages, mobile at weekends
#   demo.requests   2,500 API requests over two days, with a checkout outage on Nov 29 14:00-14:45
#   demo.telemetry  2,088 sensor readings, Nov 1-29: daily temperature cycle, draining batteries
#   demo.signups    a 700-user signup funnel whose conversion depends on the traffic source
#   demo.relay      1,200 relayed payments whose `body` is JSON encoded 1-3 times, with an Adyen outage on Nov 26
# Each topic is created only if missing, so re-running adds new demo topics to an old broker.
set -euo pipefail
BIN=/opt/kafka/bin
BOOTSTRAP=${BOOTSTRAP:-kafka:29092}

existing=$($BIN/kafka-topics.sh --bootstrap-server "$BOOTSTRAP" --list)
has_topic() { grep -qx "$1" <<<"$existing"; }

if has_topic demo.orders; then
  echo "demo.orders already seeded."
else
  $BIN/kafka-topics.sh --bootstrap-server "$BOOTSTRAP" --create --topic demo.orders --partitions 3
  $BIN/kafka-topics.sh --bootstrap-server "$BOOTSTRAP" --create --topic demo.customers --partitions 1 \
    --config cleanup.policy=compact

  statuses=(NEW PAID SHIPPED)
  for i in $(seq 1 50); do
    echo "order-$i|{\"orderId\":\"order-$i\",\"customer\":\"cust-$((i % 7))\",\"total\":$((i * 13 % 500)).99,\"status\":\"${statuses[$((i % 3))]}\"}"
  done | $BIN/kafka-console-producer.sh --bootstrap-server "$BOOTSTRAP" --topic demo.orders \
    --reader-property parse.key=true --reader-property key.separator='|'

  for i in $(seq 0 6); do
    echo "cust-$i|{\"id\":\"cust-$i\",\"name\":\"Customer $i\"}"
  done | $BIN/kafka-console-producer.sh --bootstrap-server "$BOOTSTRAP" --topic demo.customers \
    --reader-property parse.key=true --reader-property key.separator='|'

  # Consume 30 messages; offsets are committed when the consumer closes.
  $BIN/kafka-console-consumer.sh --bootstrap-server "$BOOTSTRAP" --topic demo.orders \
    --group demo-billing --from-beginning --max-messages 30 > /dev/null
  echo "Seeded demo.orders, demo.customers and consumer group demo-billing."
fi

# One event per line: `headers<TAB>key|json`. Six shapes, by i % 6:
#   0  order.created v2   customer.address.geo, items[] of objects with nested attributes, payment.card
#   1  order.created v1   older schema: flat customerId, items[].productId, no payment
#   2  payment.failed     error.retry.*, and `meta` is a string holding JSON
#   3  user.updated       quoted names ("first name", last-name), prefs 3 levels deep, changes[]
#   4  sensor.reading     deep path (a.b.c.d.e.f.g.h.i.j, past the catalog's depth limit), arrays of numbers
#   5  plain-text log     not JSON at all
events() {
  local sources=(web ios android) tiers=(gold silver bronze) cities=(Hanoi Berlin Austin Lagos)
  local countries=(VN DE US NG) brands=(visa mastercard amex) colors=(red green blue)
  for i in $(seq 1 60); do
    local src=${sources[$((i % 3))]} n=$((i % 4)) ts="2026-10-$(printf %02d $((i % 28 + 1)))T$(printf %02d $((i % 24))):15:00Z"
    local headers="x-source:$src,x-trace-id:trace-$i,content-type:application/json"
    case $((i % 6)) in
      0) printf '%s\tevt-%s|%s\n' "$headers" "$i" "{\"type\":\"order.created\",\"version\":2,\"id\":\"ord-$i\",\"occurredAt\":\"$ts\",\
\"customer\":{\"id\":\"cust-$((i % 7))\",\"email\":\"user$((i % 7))@example.com\",\"tier\":\"${tiers[$((i % 3))]}\",\"vip\":$([ $((i % 4)) = 0 ] && echo true || echo false),\
\"address\":{\"city\":\"${cities[$n]}\",\"country\":\"${countries[$n]}\",\"geo\":{\"lat\":$((10 + n * 7)).5,\"lng\":$((100 - n * 30)).25}},\"tags\":[\"${tiers[$((i % 3))]}\",\"$src\"]},\
\"items\":[{\"sku\":\"SKU-$((i % 5))\",\"qty\":$((i % 5 + 1)),\"price\":$((i * 7 % 90 + 10)).0,\"attributes\":{\"color\":\"${colors[$((i % 3))]}\",\"size\":\"M\"}},\
{\"sku\":\"SKU-$((i % 3 + 5))\",\"qty\":$((i % 3 + 1)),\"price\":$((i * 11 % 200 + 5)).5,\"attributes\":{\"color\":\"${colors[$(((i + 1) % 3))]}\",\"size\":\"L\",\"gift\":{\"wrap\":true,\"message\":\"Happy day $i\"}}}],\
\"payment\":{\"method\":\"card\",\"card\":{\"brand\":\"${brands[$((i % 3))]}\",\"last4\":\"$((4000 + i))\"}},\
\"totals\":{\"subtotal\":$((i * 9 % 400 + 20)).0,\"tax\":$((i % 30)).5,\"currency\":\"USD\"},\"notes\":null}" ;;
      1) printf '%s\tevt-%s|%s\n' "$headers" "$i" "{\"type\":\"order.created\",\"version\":1,\"id\":\"ord-$i\",\"occurredAt\":\"$ts\",\
\"customerId\":\"cust-$((i % 7))\",\"items\":[{\"productId\":$((100 + i % 9)),\"qty\":$((i % 4 + 1))}],\"total\":$((i * 5 % 300)).25}" ;;
      2) printf '%s\tevt-%s|%s\n' "$headers" "$i" "{\"type\":\"payment.failed\",\"id\":\"pay-$i\",\"orderId\":\"ord-$((i - 2))\",\"occurredAt\":\"$ts\",\
\"error\":{\"code\":\"$([ $((i % 4)) = 0 ] && echo CARD_DECLINED || echo INSUFFICIENT_FUNDS)\",\"message\":\"Payment for ord-$((i - 2)) was declined\",\
\"retry\":{\"attempts\":$((i % 5)),\"nextAt\":\"$ts\",\"backoff\":{\"strategy\":\"exponential\",\"baseMs\":500}}},\
\"meta\":\"{\\\"gateway\\\":\\\"stripe\\\",\\\"region\\\":\\\"${countries[$n]}\\\",\\\"latencyMs\\\":$((i * 17 % 900))}\"}" ;;
      3) printf '%s\tevt-%s|%s\n' "$headers" "$i" "{\"type\":\"user.updated\",\"occurredAt\":\"$ts\",\
\"user\":{\"id\":\"cust-$((i % 7))\",\"first name\":\"Ada$i\",\"last-name\":\"Lovelace\",\"age\":$((20 + i % 40)),\
\"prefs\":{\"locale\":\"$([ $((i % 2)) = 0 ] && echo en-US || echo vi-VN)\",\"notifications\":{\"email\":true,\"sms\":$([ $((i % 3)) = 0 ] && echo true || echo false),\"quietHours\":{\"from\":\"22:00\",\"to\":\"07:00\"}}}},\
\"changes\":[{\"field\":\"email\",\"from\":\"old$i@example.com\",\"to\":\"user$((i % 7))@example.com\"},{\"field\":\"prefs.locale\",\"from\":null,\"to\":\"en-US\"}]}" ;;
      4) printf '%s\tevt-%s|%s\n' "$headers" "$i" "{\"type\":\"sensor.reading\",\"device\":{\"id\":\"dev-$((i % 4))\",\"location\":{\"site\":\"plant-$n\",\"floor\":$((i % 3 + 1))}},\
\"readings\":[$((i % 50)),$((i * 3 % 70)),$((i * 7 % 90))],\"ok\":$([ $((i % 5)) = 0 ] && echo false || echo true),\
\"a\":{\"b\":{\"c\":{\"d\":{\"e\":{\"f\":{\"g\":{\"h\":{\"i\":{\"j\":\"deep-$i\"}}}}}}}}}}" ;;
      5) printf '%s\tlog-%s|%s\n' "x-source:$src,x-trace-id:trace-$i,content-type:text/plain" "$i" \
        "$([ $((i % 4)) = 1 ] && echo "WARN connection reset by peer (attempt $i)" || echo "INFO heartbeat ok seq=$i")" ;;
    esac
  done
}

if has_topic demo.events; then
  echo "demo.events already seeded."
else
  $BIN/kafka-topics.sh --bootstrap-server "$BOOTSTRAP" --create --topic demo.events --partitions 3
  events | $BIN/kafka-console-producer.sh --bootstrap-server "$BOOTSTRAP" --topic demo.events \
    --reader-property parse.headers=true --reader-property parse.key=true --reader-property key.separator='|'
  echo "Seeded demo.events."
fi

# A JSON string literal holding $1, as producers that double-encode write it.
# sed does the escaping: bash's ${s//…} is quadratic on the ~20 KB bulk payloads.
json_string() {
  local s
  s=$(printf '%s' "$1" | sed -e 's/\\/\\\\/g' -e 's/"/\\"/g')
  printf '"%s"' "${s//$'\n'/\\n}"
}

# One event per line: `headers<TAB>key|json`, headers as `name=value;…` (header values hold JSON).
# Four shapes, by i % 4; `properties` is a string holding JSON except in shape 1:
#   0  checkout   properties: cart[] of objects, page, tags (an array, itself a JSON string) and
#                 context (a JSON string inside the JSON string); x-context header is JSON too
#   1  checkout   older SDK: the same properties as a real object, so one field has both forms
#   2  identify   traits: pretty-printed JSON string with quotes and accents; properties is
#                 "[INFO] …" and note is "{draft" (they look like JSON but aren't, so stay strings)
#   3  bulk       properties: 300 line items in one string (~20 KB), for checking filter speed
analytics() {
  local plans=(free pro team) countries=(VN DE US NG) skus=(SKU-1 SKU-2 SKU-3 SKU-4 SKU-5)
  for i in $(seq 1 40); do
    local n=$((i % 4)) user="user-$((i % 9))"
    local context="{\"ip\":\"10.0.$n.$i\",\"geo\":{\"cc\":\"${countries[$n]}\",\"tz\":\"UTC+$n\"},\"device\":{\"os\":\"$([ $((i % 2)) = 0 ] && echo ios || echo android)\",\"build\":$((100 + i))}}"
    local tags="[\"${plans[$((i % 3))]}\",\"$([ $((i % 5)) = 0 ] && echo beta || echo stable)\"]"
    local cart="[{\"sku\":\"${skus[$((i % 5))]}\",\"qty\":$((i % 4 + 1)),\"price\":$((i * 7 % 90 + 10)).5,\"options\":{\"gift\":$([ $((i % 3)) = 0 ] && echo true || echo false)}},\
{\"sku\":\"${skus[$(((i + 2) % 5))]}\",\"qty\":$((i % 6 + 1)),\"price\":$((i * 3 % 50 + 5)).0}]"
    local props="{\"page\":{\"url\":\"https://shop.example/cart?step=$((i % 3 + 1))\",\"title\":\"Cart \\\"$i\\\"\"},\
\"cart\":$cart,\"total\":$((i * 19 % 400 + 20)).25,\"currency\":\"USD\",\"tags\":$(json_string "$tags"),\"context\":$(json_string "$context")}"
    local headers="x-sdk=$([ $n = 1 ] && echo analytics-js@1 || echo analytics-js@2);x-context=$context"
    case $n in
      0) printf '%s\tevt-%s|%s\n' "$headers" "$i" "{\"type\":\"track\",\"event\":\"Checkout Started\",\"userId\":\"$user\",\"properties\":$(json_string "$props")}" ;;
      1) printf '%s\tevt-%s|%s\n' "$headers" "$i" "{\"type\":\"track\",\"event\":\"Checkout Started\",\"userId\":\"$user\",\"properties\":$props}" ;;
      2) local traits
        traits=$(printf '{\n  "name": "Nguyễn Văn %s",\n  "plan": "%s",\n  "quote": "says \\"hi\\"",\n  "address": {"city": "Hà Nội", "zip": "1000%s"}\n}' \
          "$i" "${plans[$((i % 3))]}" "$((i % 10))")
        printf '%s\tidt-%s|%s\n' "$headers" "$i" "{\"type\":\"identify\",\"userId\":\"$user\",\"traits\":$(json_string "$traits"),\
\"properties\":\"[INFO] identify from settings page\",\"note\":\"{draft\"}" ;;
      3) local items="" j
        for j in $(seq 1 300); do items+="${items:+,}{\"line\":$j,\"sku\":\"BULK-$((j % 50))\",\"qty\":$(((i + j) % 9 + 1))}"; done
        printf '%s\tblk-%s|%s\n' "$headers" "$i" "{\"type\":\"track\",\"event\":\"Order Imported\",\"userId\":\"$user\",\
\"properties\":$(json_string "{\"batch\":$i,\"items\":[$items],\"context\":$(json_string "$context")}")}" ;;
    esac
  done
}

if has_topic demo.analytics; then
  echo "demo.analytics already seeded."
else
  $BIN/kafka-topics.sh --bootstrap-server "$BOOTSTRAP" --create --topic demo.analytics --partitions 3
  analytics | $BIN/kafka-console-producer.sh --bootstrap-server "$BOOTSTRAP" --topic demo.analytics \
    --reader-property parse.headers=true --reader-property headers.separator=';' \
    --reader-property headers.key.separator='=' \
    --reader-property parse.key=true --reader-property key.separator='|'
  echo "Seeded demo.analytics."
fi

# One document per line: `key|json`. Every product has the same wide shape; each fifth one also has
# `reviews` nested ten levels deep through user.profile.social.links[].
#   price.tiers[]            open-ended last tier (`max: null`)
#   variants[].stock         warehouses is a map with dynamic keys, two levels below the array
#   matrix, mixed            array of arrays; array mixing numbers, strings, null, bool, object, array
#   attrs                    keys with a dot and a space, which the query catalog has to quote
#   empty, numbers           empty containers, ints past 2^53, negatives, exponents, zero
catalog() {
  local cities=(hanoi berlin austin lagos) colors=(red green blue) sizes=(S M L XL)
  for i in $(seq 1 30); do
    local c=${colors[$((i % 3))]} w=$((i % 40 + 10)) reviews=""
    if [ $((i % 5)) = 0 ]; then
      reviews=",\"reviews\":[{\"stars\":$((i % 5 + 1)),\"user\":{\"id\":\"user-$((i % 9))\",\"profile\":{\"bio\":{\"lang\":\"vi\",\"text\":\"Rất tốt “${i}”\"},\
\"social\":{\"links\":[{\"type\":\"web\",\"url\":\"https://example.com/u/$i\",\"meta\":{\"verified\":true,\"checks\":[{\"at\":\"2026-11-01\",\"by\":{\"bot\":\"v$i\"}}]}}]}}}}]"
    fi
    printf 'SKU-%s|%s\n' "$i" "{\"sku\":\"SKU-$i\",\"name\":\"Product $i – Ünïcode ☕ 🚀\",\"active\":$([ $((i % 7)) = 0 ] && echo false || echo true),\
\"price\":{\"amount\":$((i * 13 % 200 + 5)).99,\"currency\":\"USD\",\"tiers\":[{\"min\":1,\"max\":9,\"unit\":$((i % 9 + 10)).5},{\"min\":10,\"max\":99,\"unit\":$((i % 9 + 8)).0},{\"min\":100,\"max\":null,\"unit\":$((i % 9 + 6)).25}]},\
\"dimensions\":{\"cm\":{\"w\":$w,\"h\":$((w + 5)),\"d\":$((w / 2))},\"in\":{\"w\":$((w * 10 / 25)).$((w % 10)),\"h\":$(((w + 5) * 10 / 25)).$((w % 10))}},\
\"variants\":[{\"id\":\"v1\",\"options\":{\"color\":\"$c\",\"size\":\"${sizes[$((i % 4))]}\"},\"stock\":{\"warehouses\":{\"${cities[$((i % 4))]}\":{\"onHand\":$((i * 3 % 50)),\"reserved\":$((i % 5)),\"bins\":[\"A-$((i % 9))\",\"B-$((i % 4))\"]},\"${cities[$(((i + 1) % 4))]}\":{\"onHand\":$((i * 7 % 80)),\"reserved\":0,\"bins\":[]}}}},\
{\"id\":\"v2\",\"options\":{\"color\":\"${colors[$(((i + 1) % 3))]}\"},\"stock\":{\"warehouses\":{}}}],\
\"matrix\":[[1,2,3],[4,$i,6],[7,8,[9,[10]]]],\"mixed\":[$i,\"two\",null,true,{\"k\":\"v\",\"n\":{\"deep\":[1,{\"x\":null}]}},[1,[2,[3]]]],\
\"labels\":{\"en\":\"Product $i\",\"vi\":\"Sản phẩm $i\",\"de\":\"Produkt $i\"},\"attrs\":{\"a.b\":$i,\"with space\":\"x\",\"x-y\":[{\"z.z\":1}]},\
\"empty\":{\"obj\":{},\"arr\":[],\"str\":\"\"},\"numbers\":{\"big\":9007199254740993,\"neg\":-0.$((i % 9 + 1)),\"exp\":1.5e$((i % 9 + 1)),\"zero\":0,\"float\":$i.000001}$reviews}"
  done
}

if has_topic demo.catalog; then
  echo "demo.catalog already seeded."
else
  $BIN/kafka-topics.sh --bootstrap-server "$BOOTSTRAP" --create --topic demo.catalog --partitions 3
  catalog | $BIN/kafka-console-producer.sh --bootstrap-server "$BOOTSTRAP" --topic demo.catalog \
    --reader-property parse.key=true --reader-property key.separator='|'
  echo "Seeded demo.catalog."
fi

# One event per line: `headers<TAB>key|json`, same header format as analytics. Four shapes, by i % 4:
#   0  billing   payload: JSON string; its data.object.metadata is another JSON string (three levels)
#   1  vcs       payload: a real object, but `body` is that JSON, base64 encoded
#   2  batch     records: NDJSON in one string (newline-separated documents, one with a nested string)
#   3  misc      scalars written as strings ("42", "true", "null", "[1,2,3]") plus broken JSON that stays text
webhooks() {
  local evts=(invoice.paid charge.failed customer.created) countries=(VN DE US NG)
  for i in $(seq 1 40); do
    local n=$((i % 4)) ts="2026-11-$(printf %02d $((i % 28 + 1)))T$(printf %02d $((i % 24))):30:00Z" evt=${evts[$((i % 3))]}
    local meta="{\"campaign\":{\"id\":\"cmp-$((i % 5))\",\"utm\":{\"source\":\"mail\",\"medium\":\"cpc\"}},\"seats\":$((i % 8 + 1))}"
    local headers="x-event=$evt;x-delivery=dlv-$i;content-type=application/json"
    case $n in
      0) local inner="{\"type\":\"$evt\",\"data\":{\"object\":{\"id\":\"in_$i\",\"amount\":$((i * 137 % 9000 + 100)),\"lines\":[{\"sku\":\"SKU-$((i % 5))\",\"qty\":$((i % 3 + 1))}],\"metadata\":$(json_string "$meta")}}}"
        printf '%s;x-meta=%s\twh-%s|%s\n' "$headers" "$meta" "$i" "{\"id\":\"wh-$i\",\"source\":\"billing\",\"receivedAt\":\"$ts\",\"payload\":$(json_string "$inner")}" ;;
      1) local body b64
        body="{\"ref\":\"refs/heads/main\",\"commits\":[{\"id\":\"c$i\",\"author\":{\"name\":\"Ada $i\",\"emails\":[\"ada$i@example.com\"]},\"files\":{\"added\":[\"a$i.rs\"],\"removed\":[]}}]}"
        b64=$(printf '%s' "$body" | base64 | tr -d '\n')
        printf '%s\twh-%s|%s\n' "$headers" "$i" "{\"id\":\"wh-$i\",\"source\":\"vcs\",\"receivedAt\":\"$ts\",\"payload\":{\"event\":\"push\",\"repo\":{\"owner\":{\"login\":\"acme\"},\"name\":\"kui\"}},\"body\":\"$b64\",\"encoding\":\"base64\"}" ;;
      2) local records="" j
        for j in 1 2 3; do records+="${records:+$'\n'}{\"seq\":$j,\"user\":\"user-$(((i + j) % 9))\",\"extra\":$(json_string "{\"k\":$j,\"ok\":true}")}"; done
        printf '%s\twh-%s|%s\n' "$headers" "$i" "{\"id\":\"wh-$i\",\"source\":\"batch\",\"receivedAt\":\"$ts\",\"records\":$(json_string "$records")}" ;;
      3) printf '%s\twh-%s|%s\n' "$headers" "$i" "{\"id\":\"wh-$i\",\"source\":\"misc\",\"receivedAt\":\"$ts\",\"count\":\"$i\",\"ok\":\"$([ $((i % 2)) = 0 ] && echo true || echo false)\",\"nothing\":\"null\",\
\"ids\":$(json_string "[$i,$((i + 1)),$((i + 2))]"),\"region\":\"${countries[$((i % 4))]}\",\"empty\":\"\",\"truncated\":$(json_string "{\"a\":{\"b\":[1,2"),\"version\":\"1.$i.0\"}" ;;
    esac
  done
}

if has_topic demo.webhooks; then
  echo "demo.webhooks already seeded."
else
  $BIN/kafka-topics.sh --bootstrap-server "$BOOTSTRAP" --create --topic demo.webhooks --partitions 3
  webhooks | $BIN/kafka-console-producer.sh --bootstrap-server "$BOOTSTRAP" --topic demo.webhooks \
    --reader-property parse.headers=true --reader-property headers.separator=';' \
    --reader-property headers.key.separator='=' \
    --reader-property parse.key=true --reader-property key.separator='|'
  echo "Seeded demo.webhooks."
fi

# Every payload sets window.__pwned if the UI ever lets it execute (see e2e/specs/10-untrusted-messages).
# The producer splits headers and keys on `|`, `;` and `=`, so the header and key payloads (`bare`) avoid them.
untrusted() {
  local xss='<img src=x onerror="window.__pwned=1">' bare='<b id="injected">x</b><script>window.__pwned++</script>'
  printf 'x-note=%s\t%s|%s\n' "$bare" "$bare" "{\"name\":\"$xss\",\"$xss\":\"key\"}"
  printf 'x-note=ok\tk-2|%s\n' '{"html":"<script>window.__pwned=1</script>","link":"javascript:window.__pwned=1"}'
  printf 'x-note=ok\tk-3|%s\n' '{"svg":"<svg onload=window.__pwned=1>","iframe":"<iframe srcdoc=\"<script>parent.__pwned=1</script>\">"}'
  printf 'x-note=ok\tk-4|%s\n' '<b id="injected">plain text, not JSON</b><script>window.__pwned=1</script>'
  printf 'x-note=ok\tk-5|%s\n' '{"embedded":"{\"deep\":\"<img src=x onerror=window.__pwned=1>\"}"}'
  printf 'x-note=ok\tk-6|%s\n' '{"status":"<img src=x onerror=window.__pwned=1>"}'
}

if has_topic demo.untrusted; then
  echo "demo.untrusted already seeded."
else
  $BIN/kafka-topics.sh --bootstrap-server "$BOOTSTRAP" --create --topic demo.untrusted --partitions 1
  untrusted | $BIN/kafka-console-producer.sh --bootstrap-server "$BOOTSTRAP" --topic demo.untrusted \
    --reader-property parse.headers=true --reader-property headers.separator=';' \
    --reader-property headers.key.separator='=' \
    --reader-property parse.key=true --reader-property key.separator='|'
  echo "Seeded demo.untrusted."
fi

# The Data viz topics below. Each sets its own RANDOM seed so the data is the same on every broker.
# Their loops write thousands of messages, so they use bash builtins only: a subshell per value
# (`$(date …)`) would take minutes.
export TZ=UTC
SEP_1=1788220800 NOV_1=1793491200 NOV_23=1795392000 NOV_28=1795824000 NOV_29=1795910400
# Weighted toward the working day and the evening.
HOURS=(7 8 9 9 10 10 11 11 12 12 13 14 14 15 16 17 18 19 19 20 20 21 21 22 23 0)

iso() { printf -v "$1" '%(%Y-%m-%dT%H:%M:%SZ)T' "$2"; }
money() { printf -v "$1" '%d.%02d' $(($2 / 100)) $(($2 % 100)); }

seed_json() { # topic partitions generator [extra producer properties…]
  local topic=$1 partitions=$2 generator=$3
  shift 3
  if has_topic "$topic"; then
    echo "$topic already seeded."
    return
  fi
  $BIN/kafka-topics.sh --bootstrap-server "$BOOTSTRAP" --create --topic "$topic" --partitions "$partitions"
  "$generator" | $BIN/kafka-console-producer.sh --bootstrap-server "$BOOTSTRAP" --topic "$topic" \
    --reader-property parse.key=true --reader-property key.separator='|' "$@"
  echo "Seeded $topic."
}

# `key|json`. Orders grow toward November (the later of two random days), drift from weekends to
# Friday, and 7% land on Black Friday (Nov 27) with deeper discounts. `discount` is usually absent.
sales() {
  RANDOM=101
  local countries=(DE FR GB US US CA VN JP SG BR MX) regions=(EMEA EMEA EMEA AMER AMER AMER APAC APAC APAC LATAM LATAM)
  local categories=(Electronics Apparel Home Books Toys Grocery) prefixes=(EL AP HO BK TY GR)
  local bases=(14999 3999 5999 1599 2499 899) weights=(0 0 0 1 1 1 2 2 3 4 5 5)
  local channels=(web web web web web ios ios ios android android store)
  local segments=(new new returning returning returning vip) payments=(card card card paypal applepay giftcard)
  local i day a b dow hour ts at c k qty unit gross pct off net unit_s net_s off_s discount
  for ((i = 1; i <= 2000; i++)); do
    if ((RANDOM % 100 < 7)); then
      day=87
    else
      a=$((RANDOM % 91)) b=$((RANDOM % 91))
      day=$((a > b ? a : b))
      dow=$(((SEP_1 / 86400 + day + 4) % 7))
      if ((dow == 0 || dow == 6)) && ((RANDOM % 10 < 4)); then day=$((day - (dow == 6 ? 1 : 2))); fi
    fi
    hour=${HOURS[RANDOM % ${#HOURS[@]}]}
    ts=$((SEP_1 + day * 86400 + hour * 3600 + RANDOM % 3600))
    iso at "$ts"
    c=$((RANDOM % ${#countries[@]})) k=${weights[RANDOM % ${#weights[@]}]}
    qty=$((RANDOM % 10 < 7 ? 1 : 2 + RANDOM % 4))
    unit=$((bases[k] * (80 + RANDOM % 41) / 10000 * 100 + 99))
    gross=$((qty * unit)) pct=0
    if ((day == 87)); then
      if ((RANDOM % 10 < 7)); then pct=$((20 + RANDOM % 21)); fi
    elif ((RANDOM % 100 < 15)); then
      pct=$((5 + RANDOM % 11))
    fi
    off=$((gross * pct / 100)) net=$((gross - gross * pct / 100))
    money unit_s "$unit"
    money net_s "$net"
    discount=""
    if ((pct > 0)); then
      money off_s "$off"
      discount=",\"discount\":$off_s,\"discountPct\":$pct"
    fi
    printf 'S-%d|{"orderId":"S-%d","orderedAt":"%s","region":"%s","country":"%s","channel":"%s","category":"%s","sku":"%s-%d","quantity":%d,"unitPrice":%s,"revenue":%s%s,"currency":"USD","customer":{"id":"c-%d","segment":"%s"},"payment":"%s"}\n' \
      $((100000 + i)) $((100000 + i)) "$at" "${regions[c]}" "${countries[c]}" "${channels[RANDOM % ${#channels[@]}]}" \
      "${categories[k]}" "${prefixes[k]}" $((100 + RANDOM % 40)) "$qty" "$unit_s" "$net_s" "$discount" \
      $((RANDOM % 400)) "${segments[RANDOM % ${#segments[@]}]}" "${payments[RANDOM % ${#payments[@]}]}"
  done
}

# `key|json`. `ts` is epoch millis. Weekends (Nov 28-29) lean mobile. Direct visits have no `referrer`.
pageviews() {
  RANDOM=202
  local pages=(/ / / / / / /docs /docs /docs /docs /pricing /pricing /pricing /blog/consumer-lag /blog/consumer-lag
    /signup /signup /login /login /docs/query /changelog)
  local refs=(google google google google direct direct direct newsletter twitter hn github)
  local weekday_devices=(desktop desktop desktop desktop mobile mobile tablet) weekend_devices=(desktop mobile mobile mobile tablet)
  local browsers=(chrome chrome chrome safari safari firefox edge) countries=(US US US DE GB VN IN BR JP FR)
  local i day hour ms page ref device bounced duration scroll referrer
  for ((i = 1; i <= 3000; i++)); do
    day=$((RANDOM % 7)) hour=${HOURS[RANDOM % ${#HOURS[@]}]}
    ms=$(((NOV_23 + day * 86400 + hour * 3600 + RANDOM % 3600) * 1000 + RANDOM % 1000))
    page=${pages[RANDOM % ${#pages[@]}]} ref=${refs[RANDOM % ${#refs[@]}]}
    if ((day >= 5)); then device=${weekend_devices[RANDOM % ${#weekend_devices[@]}]}; else device=${weekday_devices[RANDOM % ${#weekday_devices[@]}]}; fi
    if ((RANDOM % 100 < (${#page} == 1 ? 45 : 25))); then
      bounced=true duration=$((500 + RANDOM % 4000)) scroll=$((RANDOM % 30))
    else
      bounced=false duration=$((5000 + RANDOM % 1200 * 100)) scroll=$((30 + RANDOM % 71))
    fi
    referrer=""
    if [ "$ref" != direct ]; then referrer=",\"referrer\":\"$ref\""; fi
    printf 's-%d|{"ts":%d,"sessionId":"s-%d","page":"%s"%s,"device":"%s","browser":"%s","country":"%s","durationMs":%d,"scrollDepth":%d,"bounced":%s}\n' \
      $((RANDOM % 900)) "$ms" $((RANDOM % 900)) "$page" "$referrer" "$device" "${browsers[RANDOM % ${#browsers[@]}]}" \
      "${countries[RANDOM % ${#countries[@]}]}" "$duration" "$scroll" "$bounced"
  done
}

# `headers<TAB>key|json`. `time` has no zone (read as UTC) and `bytes` is a number written as text.
# 300 requests fall in the outage window, where checkout answers 503 for most calls and is 10x slower.
requests() {
  RANDOM=303
  local services=(gateway gateway gateway catalog catalog catalog checkout checkout auth) regions=(eu-west-1 us-east-1 us-east-1)
  local ok=(200 200 200 200 200 200 200 200 200 200 200 200 200 200 200 200 201 304 400 401 404 500)
  local i ts svc incident base method route status latency at error
  for ((i = 1; i <= 2500; i++)); do
    incident=$((i % 25 < 3))
    if ((incident)); then
      ts=$((NOV_29 + 14 * 3600 + RANDOM % 2700))
      if ((RANDOM % 10 < 6)); then svc=checkout; else svc=${services[RANDOM % ${#services[@]}]}; fi
    else
      ts=$((NOV_28 + RANDOM % 2 * 86400 + ${HOURS[RANDOM % ${#HOURS[@]}]} * 3600 + RANDOM % 3600))
      svc=${services[RANDOM % ${#services[@]}]}
    fi
    case $svc in
      gateway) base=8 method=GET
        if ((RANDOM % 2)); then route=/v1/health; else route=/v1/config; fi ;;
      catalog) base=45 method=GET
        case $((RANDOM % 3)) in 0) route=/v1/products ;; 1) route=/v1/products/{id} ;; *) route=/v1/search ;; esac ;;
      checkout) base=120
        case $((RANDOM % 3)) in 0) method=POST route=/v1/cart ;; 1) method=POST route=/v1/orders ;; *) method=GET route=/v1/orders/{id} ;; esac ;;
      auth) base=60 method=POST
        if ((RANDOM % 2)); then route=/v1/login; else route=/v1/token; fi ;;
    esac
    status=${ok[RANDOM % ${#ok[@]}]}
    latency=$((base + RANDOM % base))
    if ((RANDOM % 100 < 5)); then latency=$((latency * (4 + RANDOM % 6))); fi
    if ((incident)) && [ "$svc" = checkout ]; then
      latency=$((latency * 10))
      if ((RANDOM % 100 < 70)); then status=503; fi
    fi
    error=""
    if ((status == 503)); then
      error=',"error":{"code":"UPSTREAM_UNAVAILABLE"}'
    elif ((status >= 500)); then
      error=',"error":{"code":"INTERNAL"}'
    fi
    printf -v at '%(%Y-%m-%d %H:%M:%S)T' "$ts"
    printf 'x-service:%s,x-region:%s\treq-%d|{"requestId":"req-%d","time":"%s","service":"%s","method":"%s","route":"%s","status":%d,"latencyMs":%d,"bytes":"%d"%s}\n' \
      "$svc" "${regions[RANDOM % ${#regions[@]}]}" "$i" "$i" "$at" "$svc" "$method" "$route" "$status" "$latency" \
      $((200 + RANDOM % 8000)) "$error"
  done
}

# `key|json`, every 2 hours per sensor. Temperature follows a daily cycle and Berlin cools through
# the month; dev-4's battery is swapped on Nov 15. 2% of readings drop out (null temperature).
# Hanoi sensors write local time (+07:00) and dev-6 writes temperature as text.
telemetry() {
  RANDOM=404
  local sites=(berlin berlin austin austin hanoi hanoi) bases=(190 200 240 250 290 300) cooling=(3 3 1 1 0 0)
  # Tenths of a degree added at each 2-hour slot of local time, coldest before dawn.
  local cycle=(-30 -40 -45 -30 -5 20 40 50 45 25 0 -15)
  local day slot s ts local_slot temp temp_s battery status at vib
  for ((day = 0; day < 29; day++)); do
    for ((slot = 0; slot < 12; slot++)); do
      for ((s = 0; s < 6; s++)); do
        ts=$((NOV_1 + day * 86400 + slot * 7200 + RANDOM % 300))
        local_slot=$(((slot + (s >= 4 ? 4 : 0)) % 12))
        temp=$((bases[s] + cycle[local_slot] - day * cooling[s] + RANDOM % 21 - 10))
        temp_s="$((temp / 10)).$((temp % 10))"
        if ((s == 5)); then temp_s="\"$temp_s\""; fi
        if ((RANDOM % 100 < 2)); then temp_s=null; fi
        if ((s == 3)); then
          battery=$((day < 14 ? 60 - day * 4 : 100 - (day - 14) * 4))
        else
          battery=$((100 - day * (2 + s % 3) - slot / 6))
        fi
        battery=$((battery < 3 ? 3 : battery))
        if ((battery < 20)); then status=low_battery; elif ((RANDOM % 100 < 3)); then status=error; else status=ok; fi
        if ((s >= 4)); then printf -v at '%(%Y-%m-%dT%H:%M:%S)T+07:00' $((ts + 25200)); else iso at "$ts"; fi
        vib=$((RANDOM % 40))
        printf 'dev-%d|{"sensorId":"dev-%d","site":"%s","recordedAt":"%s","temperature":%s,"humidity":%d,"battery":%d,"status":"%s","vibration":[%d,%d,%d]}\n' \
          $((s + 1)) $((s + 1)) "${sites[s]}" "$at" "$temp_s" $((40 + RANDOM % 35)) "$battery" "$status" \
          "$vib" $((vib + RANDOM % 15)) $((vib + RANDOM % 30))
      done
    done
  done
}

# `key|json`, one event per funnel stage a user reaches: visited → signed_up → activated → subscribed.
# `date` is a plain date. `tags` is an array, so grouping by tags[*] counts a user in each of its tags.
signups() {
  RANDOM=505
  local sources=(organic organic organic ads ads referral partner) countries=(US US DE GB VN IN BR)
  local tag_pool=(newsletter trial webinar mobile beta) stages=(visited signed_up activated subscribed)
  local plans=(pro pro pro team team enterprise) mrrs=(29 29 29 99 99 499)
  local u src p1 p2 p3 a b day reached stage tags t extra date country plan
  for ((u = 1; u <= 700; u++)); do
    src=${sources[RANDOM % ${#sources[@]}]} country=${countries[RANDOM % ${#countries[@]}]}
    case $src in
      organic) p1=55 p2=60 p3=25 ;;
      ads) p1=35 p2=40 p3=12 ;;
      referral) p1=75 p2=70 p3=40 ;;
      partner) p1=65 p2=55 p3=30 ;;
    esac
    reached=0
    if ((RANDOM % 100 < p1)); then
      reached=1
      if ((RANDOM % 100 < p2)); then
        reached=2
        if ((RANDOM % 100 < p3)); then reached=3; fi
      fi
    fi
    tags=""
    for t in "${tag_pool[@]}"; do
      if ((RANDOM % 100 < 25)); then tags+="${tags:+,}\"$t\""; fi
    done
    a=$((RANDOM % 91)) b=$((RANDOM % 91))
    day=$((a > b ? a : b))
    for ((stage = 0; stage <= reached; stage++)); do
      printf -v date '%(%Y-%m-%d)T' $((SEP_1 + day * 86400))
      extra=""
      if ((stage == 3)); then
        plan=$((RANDOM % ${#plans[@]}))
        extra=",\"plan\":\"${plans[plan]}\",\"mrr\":${mrrs[plan]}"
      fi
      printf 'u-%d|{"event":"%s","step":%d,"userId":"u-%d","date":"%s","source":"%s","country":"%s","tags":[%s]%s}\n' \
        "$u" "${stages[stage]}" $((stage + 1)) "$u" "$date" "$src" "$country" "$tags" "$extra"
      day=$((day + RANDOM % 4))
      day=$((day > 90 ? 90 : day))
    done
  done
}

seed_json demo.sales 3 sales
seed_json demo.pageviews 3 pageviews
seed_json demo.requests 3 requests --reader-property parse.headers=true
seed_json demo.telemetry 3 telemetry
seed_json demo.signups 3 signups

# Writes $2 as a JSON string literal into the variable named $1. Builtins only, unlike `json_string`:
# relay() calls it thousands of times, and its strings are small enough for ${…//…}.
quote_into() {
  local s=${2//\\/\\\\}
  s=${s//\"/\\\"}
  printf -v "$1" '"%s"' "$s"
}

# `key|json`. Payment events relayed from a queue, Nov 23-29. `body` holds the event as JSON text
# encoded once (direct), twice (sns: stringified again by the relay) or three times (lambda: SNS
# inside a Lambda envelope), so one field has all three depths. Inside it, `meta` is another JSON
# string and `note` is a quoted plain string ("\"retry\"") that must stay text. On Nov 26 10:00-12:00
# Adyen payments mostly fail and retries flood in: chart `body.status` by `body.gateway` to find it.
relay() {
  RANDOM=303
  local relays=(direct sns sns lambda) gateways=(stripe stripe adyen paypal) countries=(US US DE GB VN BR JP)
  local tiers=(free pro pro team) skus=(SKU-1 SKU-2 SKU-3 SKU-4 SKU-5) channels=(email ads)
  local i day hour ts at relay gateway country status fails attempt amount amount_s qty meta event note body depth
  for ((i = 1; i <= 1200; i++)); do
    day=$((RANDOM % 7)) hour=${HOURS[RANDOM % ${#HOURS[@]}]}
    relay=${relays[RANDOM % 4]} gateway=${gateways[RANDOM % 4]} country=${countries[RANDOM % 7]}
    # Clients retrying through the outage add a burst of Adyen traffic.
    if ((RANDOM % 100 < 8)); then day=3 hour=$((10 + RANDOM % 2)) gateway=adyen; fi
    ts=$((NOV_23 + day * 86400 + hour * 3600 + RANDOM % 3600))
    iso at "$ts"
    fails=4
    if [[ $gateway == adyen ]] && ((day == 3 && hour >= 10 && hour < 12)); then fails=70; fi
    if ((RANDOM % 100 < fails)); then status=failed; elif ((RANDOM % 100 < 5)); then status=refunded; else status=paid; fi
    qty=$((1 + RANDOM % 3)) amount=$(((900 + RANDOM % 15000) * qty))
    money amount_s "$amount"
    note="" attempt=1
    if [[ $status == failed ]]; then
      quote_into note '"retry"'
      note=",\"note\":$note" attempt=$((1 + RANDOM % 3))
    fi
    quote_into meta "{\"attempt\":$attempt,\"campaign\":{\"id\":\"cmp-$((RANDOM % 5))\",\"channel\":\"${channels[RANDOM % 2]}\"}}"
    event="{\"event\":\"payment.$status\",\"at\":\"$at\",\"status\":\"$status\",\"gateway\":\"$gateway\",\
\"order\":{\"id\":\"ord-$i\",\"amount\":$amount_s,\"currency\":\"USD\",\"country\":\"$country\",\
\"items\":[{\"sku\":\"${skus[RANDOM % 5]}\",\"qty\":$qty}]},\"customer\":{\"id\":\"c-$((RANDOM % 300))\",\"tier\":\"${tiers[RANDOM % 4]}\"},\
\"meta\":$meta$note}"
    case $relay in direct) depth=1 ;; sns) depth=2 ;; lambda) depth=3 ;; esac
    body=$event
    while ((depth-- > 0)); do quote_into body "$body"; done
    printf 'msg-%d|{"messageId":"msg-%d","relay":"%s","receivedAt":"%s","body":%s}\n' "$i" "$i" "$relay" "$at" "$body"
  done
}

seed_json demo.relay 3 relay
