import { onRequest as __api_access_js_onRequest } from "C:\\Users\\Pc\\Documents\\alfa-trader-worktrees\\other-tasks\\functions\\api\\access.js"
import { onRequest as __api_ai_js_onRequest } from "C:\\Users\\Pc\\Documents\\alfa-trader-worktrees\\other-tasks\\functions\\api\\ai.js"
import { onRequest as __api_ai_checklist_js_onRequest } from "C:\\Users\\Pc\\Documents\\alfa-trader-worktrees\\other-tasks\\functions\\api\\ai-checklist.js"
import { onRequest as __api_analytics_js_onRequest } from "C:\\Users\\Pc\\Documents\\alfa-trader-worktrees\\other-tasks\\functions\\api\\analytics.js"
import { onRequest as __api_chat_admin_js_onRequest } from "C:\\Users\\Pc\\Documents\\alfa-trader-worktrees\\other-tasks\\functions\\api\\chat-admin.js"
import { onRequest as __api_contrib_js_onRequest } from "C:\\Users\\Pc\\Documents\\alfa-trader-worktrees\\other-tasks\\functions\\api\\contrib.js"
import { onRequest as __api_eco_cal_js_onRequest } from "C:\\Users\\Pc\\Documents\\alfa-trader-worktrees\\other-tasks\\functions\\api\\eco-cal.js"
import { onRequest as __api_edu_shared_js_onRequest } from "C:\\Users\\Pc\\Documents\\alfa-trader-worktrees\\other-tasks\\functions\\api\\edu-shared.js"
import { onRequest as __api_notion_callback_js_onRequest } from "C:\\Users\\Pc\\Documents\\alfa-trader-worktrees\\other-tasks\\functions\\api\\notion-callback.js"
import { onRequest as __api_notion_sync_js_onRequest } from "C:\\Users\\Pc\\Documents\\alfa-trader-worktrees\\other-tasks\\functions\\api\\notion-sync.js"
import { onRequest as __api_notion_trades_js_onRequest } from "C:\\Users\\Pc\\Documents\\alfa-trader-worktrees\\other-tasks\\functions\\api\\notion-trades.js"
import { onRequest as __api_tg_js_onRequest } from "C:\\Users\\Pc\\Documents\\alfa-trader-worktrees\\other-tasks\\functions\\api\\tg.js"

export const routes = [
    {
      routePath: "/api/access",
      mountPath: "/api",
      method: "",
      middlewares: [],
      modules: [__api_access_js_onRequest],
    },
  {
      routePath: "/api/ai",
      mountPath: "/api",
      method: "",
      middlewares: [],
      modules: [__api_ai_js_onRequest],
    },
  {
      routePath: "/api/ai-checklist",
      mountPath: "/api",
      method: "",
      middlewares: [],
      modules: [__api_ai_checklist_js_onRequest],
    },
  {
      routePath: "/api/analytics",
      mountPath: "/api",
      method: "",
      middlewares: [],
      modules: [__api_analytics_js_onRequest],
    },
  {
      routePath: "/api/chat-admin",
      mountPath: "/api",
      method: "",
      middlewares: [],
      modules: [__api_chat_admin_js_onRequest],
    },
  {
      routePath: "/api/contrib",
      mountPath: "/api",
      method: "",
      middlewares: [],
      modules: [__api_contrib_js_onRequest],
    },
  {
      routePath: "/api/eco-cal",
      mountPath: "/api",
      method: "",
      middlewares: [],
      modules: [__api_eco_cal_js_onRequest],
    },
  {
      routePath: "/api/edu-shared",
      mountPath: "/api",
      method: "",
      middlewares: [],
      modules: [__api_edu_shared_js_onRequest],
    },
  {
      routePath: "/api/notion-callback",
      mountPath: "/api",
      method: "",
      middlewares: [],
      modules: [__api_notion_callback_js_onRequest],
    },
  {
      routePath: "/api/notion-sync",
      mountPath: "/api",
      method: "",
      middlewares: [],
      modules: [__api_notion_sync_js_onRequest],
    },
  {
      routePath: "/api/notion-trades",
      mountPath: "/api",
      method: "",
      middlewares: [],
      modules: [__api_notion_trades_js_onRequest],
    },
  {
      routePath: "/api/tg",
      mountPath: "/api",
      method: "",
      middlewares: [],
      modules: [__api_tg_js_onRequest],
    },
  ]