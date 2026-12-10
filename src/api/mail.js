import axios from "axios";
import cookies from "js-cookie";
import request from "@/utils/request.js";

/** 获取当前用户未读邮件汇总（顶栏、首页卡片、60s 轮询共用） */
export function getMailUnreadSummary(limit = 100) {
  return request({
    url: "/api/mail/unread-summary",
    method: "get",
    params: { limit },
  });
}

/** 分页查询邮件列表 */
export function getMailList(params) {
  return request({
    url: "/api/mail/list",
    method: "get",
    params,
  });
}

/** 查询单封邮件详情（autoRead=true 时自动标已读并异步回写 163） */
export function getMailDetail(id, autoRead = true) {
  return request({
    url: "/api/mail/detail",
    method: "get",
    params: { id, autoRead },
  });
}

/** 批量标为已读 */
export function markMailsRead(ids) {
  return request({
    url: "/api/mail/mark-read",
    method: "post",
    data: { ids },
  });
}

/** 批量标为未读（仅改本地当前用户态） */
export function markMailsUnread(ids) {
  return request({
    url: "/api/mail/mark-unread",
    method: "post",
    data: { ids },
  });
}

/** 当前用户全部未读标为已读 */
export function markAllMailsRead() {
  return request({
    url: "/api/mail/mark-all-read",
    method: "post",
    data: {},
  });
}

/**
 * 手动触发 163 同步：
 * - syncMailbox(false) / syncMailbox()：常规增量同步
 * - syncMailbox(true) / syncMailbox({ resetCursor: true })：重置游标全量重扫
 * - syncMailbox({ lookbackDays: 7 })：不重置游标，增量回溯补拉近 N 天漏收邮件
 */
export function syncMailbox(options = false) {
  const payload =
    typeof options === "object" && options !== null
      ? {
          reset_cursor: Boolean(options.resetCursor),
          ...(options.lookbackDays ? { lookback_days: Number(options.lookbackDays) } : {}),
        }
      : { reset_cursor: Boolean(options) };
  return request({
    url: "/api/mail/sync",
    method: "post",
    data: payload,
    timeout: 120000,
  });
}

/**
 * 按需流式下载附件：
 * 绕过 request.js 的 JSON code 拦截器，直接用原始 axios + responseType: "blob"。
 * 若服务端返回 JSON 错误（如原邮件在 163 已被删），把 blob 还原为文本解析 msg 抛出。
 */
export async function downloadMailAttachment(attachmentId, fallbackFileName = "attachment") {
  const res = await axios.get("/api/mail/attachment/download", {
    params: { id: attachmentId },
    responseType: "blob",
    timeout: 120000,
    headers: {
      Authorization: cookies.get("Authorization") || "",
    },
  });

  const contentType = res.headers["content-type"] || "";
  if (contentType.includes("application/json")) {
    const text = await res.data.text();
    let msg = "附件下载失败";
    try {
      const json = JSON.parse(text);
      msg = json.msg || msg;
    } catch {
      // ignore
    }
    throw new Error(msg);
  }

  let fileName = fallbackFileName;
  const disposition = res.headers["content-disposition"] || "";
  const utf8Match = disposition.match(/filename\*=UTF-8''([^;]+)/i);
  if (utf8Match && utf8Match[1]) {
    try {
      fileName = decodeURIComponent(utf8Match[1]);
    } catch {
      // fallback
    }
  }

  const blobUrl = window.URL.createObjectURL(res.data);
  const link = document.createElement("a");
  link.href = blobUrl;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.URL.revokeObjectURL(blobUrl);
}

// ==================== 系统管理 → 邮箱配置（仅超管） ====================

export function getMailConfig() {
  return request({
    url: "/api/system/mail-config/current",
    method: "get",
  });
}

export function saveMailConfig(data) {
  return request({
    url: "/api/system/mail-config/save",
    method: "post",
    data,
  });
}

export function testMailConfig(data) {
  return request({
    url: "/api/system/mail-config/test",
    method: "post",
    data,
    timeout: 30000,
  });
}
