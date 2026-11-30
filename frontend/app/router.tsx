import { ErrorBoundary } from "@/components/error-boundary";
import { ActionPage, ActionsPage } from "@/features/actions";
import { BrokersPage } from "@/features/brokers";
import { ConsumerGroupsPage } from "@/features/consumer-groups";
import { DashboardPage } from "@/features/dashboard";
import { DataVizPage } from "@/features/dataviz";
import { TopicPage, TopicsPage } from "@/features/topics";

import { useNavigation, type Route } from "./stores/navigation-store";

/** Renders the page for the current route, easing it in on each navigation. */
export function Router() {
  const route = useNavigation((s) => s.route);
  const clusterId = useNavigation((s) => s.clusterId);
  // A new key per page remounts the wrapper, which replays the enter animation.
  const pageKey = `${clusterId}/${route.page}/${routeParam(route)}`;

  return (
    <div key={pageKey} className="page-enter flex min-h-0 flex-1 flex-col">
      {/* Inside the keyed wrapper, so leaving a page that crashed clears the error, and the sidebar stays usable. */}
      <ErrorBoundary>
        <Page />
      </ErrorBoundary>
    </div>
  );
}

function Page() {
  const route = useNavigation((s) => s.route);
  const clusterId = useNavigation((s) => s.clusterId);

  // `key` resets page state (filters, dialogs) when switching clusters.
  switch (route.page) {
    case "dashboard":
      return <DashboardPage key={clusterId} />;
    case "brokers":
      return <BrokersPage key={clusterId} />;
    case "topics":
      return <TopicsPage key={clusterId} />;
    case "topic":
      return <TopicPage key={`${clusterId}/${route.topic}`} topic={route.topic} />;
    case "consumer-groups":
      return <ConsumerGroupsPage key={clusterId} />;
    case "dataviz":
      return <DataVizPage key={clusterId} />;
    case "actions":
      return <ActionsPage key={clusterId} />;
    case "action":
      return <ActionPage key={`${clusterId}/${route.actionId}`} actionId={route.actionId} />;
  }
}

function routeParam(route: Route): string {
  switch (route.page) {
    case "topic":
      return route.topic;
    case "action":
      return route.actionId;
    default:
      return "";
  }
}
