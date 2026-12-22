import Page from "@/components/layout/Page";
import { requireAuth } from "@/lib/auth";
import AutomaticFeederClient from "./AutomaticFeederClient";
import FeederScheduleManager from "./FeederScheduleManager";
import FeederScheduleSettings from "./FeederScheduleSettings";

export default async function Feeders() {
  await requireAuth();

  return (
    <Page>
      <AutomaticFeederClient
        scheduleContent={<FeederScheduleManager />}
        settingsContent={<FeederScheduleSettings />}
      />
    </Page>
  );
}
