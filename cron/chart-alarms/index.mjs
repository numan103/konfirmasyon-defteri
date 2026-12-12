import { runChartAlarms } from '../../lib/chart-alarm-service.mjs';

export default {
  async scheduled(controller, env) {
    await runChartAlarms(env, { now: controller.scheduledTime });
  }
};
