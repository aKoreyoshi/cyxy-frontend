import request from "@/utils/request.js";

/* ======================== 货件动态 ======================== */

export function getShipmentSummary() {
  return request({ url: "/api/shipment/summary", method: "get" });
}

export function getShipmentList(params) {
  return request({ url: "/api/shipment/list", method: "get", params });
}

export function getShipmentDetail(id) {
  return request({ url: `/api/shipment/detail/${id}`, method: "get" });
}

export function createShipment(data) {
  return request({ url: "/api/shipment/create", method: "post", data });
}

export function updateShipment(data) {
  return request({ url: "/api/shipment/update", method: "post", data });
}

export function deleteShipment(id) {
  return request({ url: "/api/shipment/delete", method: "post", data: { id } });
}

export function updateShipmentStatus(id, shipmentStatus) {
  return request({
    url: "/api/shipment/status",
    method: "post",
    data: { id, shipment_status: shipmentStatus },
  });
}

export function saveShipmentTracking(data) {
  return request({ url: "/api/shipment/tracking/save", method: "post", data });
}

export function deleteShipmentTracking(id) {
  return request({ url: "/api/shipment/tracking/delete", method: "post", data: { id } });
}

export function syncShipmentTrackings(shipmentId = null) {
  return request({
    url: "/api/shipment/sync",
    method: "post",
    data: shipmentId ? { shipment_id: shipmentId } : {},
    timeout: 120000,
  });
}

export function getShipmentsByProduct(productId) {
  return request({ url: `/api/shipment/by-product/${productId}`, method: "get" });
}

export function getShipmentDashboardSummary() {
  return request({ url: "/api/shipment/dashboard-summary", method: "get" });
}

/* ======================== 货件提醒（顶栏统一通知中心） ======================== */

export function getShipmentNoticeUnreadSummary() {
  return request({ url: "/api/shipment/notice/unread-summary", method: "get" });
}

export function markShipmentNoticeRead(id) {
  return request({ url: "/api/shipment/notice/mark-read", method: "post", data: { id } });
}

export function markAllShipmentNoticesRead() {
  return request({ url: "/api/shipment/notice/mark-all-read", method: "post", data: {} });
}

/* ======================== 物流配置与常用承运商 ======================== */

export function getLogisticsConfig() {
  return request({ url: "/api/logistics/config", method: "get" });
}

export function saveLogisticsConfig(data) {
  return request({ url: "/api/logistics/config/save", method: "post", data });
}

export function testLogisticsConfig(data = {}) {
  return request({ url: "/api/logistics/config/test", method: "post", data, timeout: 30000 });
}

export function getCarrierOptions() {
  return request({ url: "/api/logistics/carrier/options", method: "get" });
}

export function listLogisticsCarriers() {
  return request({ url: "/api/logistics/carrier/list", method: "get" });
}

export function saveLogisticsCarrier(data) {
  return request({ url: "/api/logistics/carrier/save", method: "post", data });
}

export function deleteLogisticsCarrier(id) {
  return request({ url: "/api/logistics/carrier/delete", method: "post", data: { id } });
}

export function listSpAccounts() {
  return request({ url: "/api/logistics/sp-account/list", method: "get" });
}
