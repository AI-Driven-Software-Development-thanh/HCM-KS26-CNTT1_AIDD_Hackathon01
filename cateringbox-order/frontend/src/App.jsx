import { useEffect, useMemo, useState } from "react";
import {
  changeOrderQuantity,
  confirmOrder,
  createOrder,
  deliverOrder,
  fetchDailyReport,
  fetchHealth,
  fetchMenuItems,
  fetchOrderDetail,
  fetchOrders,
} from "./api/ordersApi";

const STATUS_LABELS = {
  PENDING: "Chờ xác nhận",
  CONFIRMED: "Đã xác nhận",
  DELIVERED: "Đã giao",
  CANCELLED: "Đã huỷ",
};

const MAX_SERVICE_FEE = 150000;
const LATE_FEE_WAIVER_MINUTES = 30;
const FULL_PRICE_ADDED_BOXES = 10;

const money = (value) => `${Number(value || 0).toLocaleString("vi-VN")} VND`;

function addDays(dateStr, offsetDays) {
  if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return "";
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + offsetDays));
  return dt.toISOString().slice(0, 10);
}

function estimateAddedFee(unitPrice, addedBoxes) {
  if (!addedBoxes || addedBoxes <= 0) return 0;
  const fullBoxes = Math.min(addedBoxes, FULL_PRICE_ADDED_BOXES);
  const discountedBoxes = Math.max(addedBoxes - FULL_PRICE_ADDED_BOXES, 0);
  const discountedFee = Math.floor((discountedBoxes * unitPrice * 90 + 50) / 100);
  return fullBoxes * unitPrice + discountedFee;
}

function estimateDeliveryFees(subtotal, lateMinutes) {
  const safeLate = Number.isFinite(lateMinutes) && lateMinutes >= 0 ? Math.floor(lateMinutes) : 0;
  const waived = safeLate >= LATE_FEE_WAIVER_MINUTES;
  const rawService = waived ? 0 : Math.floor((subtotal * 5 + 99999) / 100000) * 1000;
  const capped = !waived && rawService > MAX_SERVICE_FEE;
  const serviceFee = Math.min(MAX_SERVICE_FEE, rawService);
  const vatAmount = Math.floor(((subtotal + serviceFee) * 8 + 50000) / 100000) * 1000;
  return {
    serviceFee,
    vatAmount,
    totalAmount: subtotal + serviceFee + vatAmount,
    waived,
    capped,
  };
}

function Icon({ name, size = 16 }) {
  const props = {
    width: size,
    height: size,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: "2",
    strokeLinecap: "round",
    strokeLinejoin: "round",
    "aria-hidden": "true",
  };
  switch (name) {
    case "box":
      return (
        <svg {...props}>
          <path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z" />
          <path d="m3.3 7 8.7 5 8.7-5" />
          <path d="M12 22V12" />
        </svg>
      );
    case "refresh":
      return (
        <svg {...props}>
          <path d="M3 12a9 9 0 0 1 15-6.7L21 8" />
          <path d="M21 3v5h-5" />
          <path d="M21 12a9 9 0 0 1-15 6.7L3 16" />
          <path d="M8 16H3v5" />
        </svg>
      );
    case "plus":
      return (
        <svg {...props}>
          <path d="M12 5v14" />
          <path d="M5 12h14" />
        </svg>
      );
    case "check":
      return (
        <svg {...props}>
          <path d="M20 6 9 17l-5-5" />
        </svg>
      );
    case "clock":
      return (
        <svg {...props}>
          <circle cx="12" cy="12" r="9" />
          <path d="M12 7v5l3 2" />
        </svg>
      );
    case "truck":
      return (
        <svg {...props}>
          <path d="M10 17h4V5H2v12h3" />
          <path d="M20 17h2v-3.34a4 4 0 0 0-1.17-2.83L19 9h-5v8h1" />
          <circle cx="7.5" cy="17.5" r="2.5" />
          <circle cx="17.5" cy="17.5" r="2.5" />
        </svg>
      );
    case "chart":
      return (
        <svg {...props}>
          <path d="M3 3v18h18" />
          <path d="M7 16v-5" />
          <path d="M12 16V8" />
          <path d="M17 16v-3" />
        </svg>
      );
    case "history":
      return (
        <svg {...props}>
          <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
          <path d="M3 3v5h5" />
          <path d="M12 7v5l3 2" />
        </svg>
      );
    case "alert":
      return (
        <svg {...props}>
          <circle cx="12" cy="12" r="9" />
          <path d="M12 8v4" />
          <path d="M12 16h.01" />
        </svg>
      );
    case "close":
      return (
        <svg {...props}>
          <path d="M18 6 6 18" />
          <path d="m6 6 12 12" />
        </svg>
      );
    case "utensils":
      return (
        <svg {...props}>
          <path d="M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2" />
          <path d="M7 2v20" />
          <path d="M21 15V2a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2h3Zm0 0v7" />
        </svg>
      );
    default:
      return null;
  }
}

export default function App() {
  const [today, setToday] = useState("");
  const [menuItems, setMenuItems] = useState([]);
  const [orders, setOrders] = useState([]);
  const [form, setForm] = useState({
    menuItemId: "",
    companyName: "",
    deliveryDate: "",
    quantity: "10",
  });
  const [filters, setFilters] = useState({ status: "", date: "" });
  const [banner, setBanner] = useState(null);
  const [editingOrder, setEditingOrder] = useState(null);
  const [newQuantity, setNewQuantity] = useState("");
  const [historyPanel, setHistoryPanel] = useState(null);
  const [deliveringOrder, setDeliveringOrder] = useState(null);
  const [lateMinutes, setLateMinutes] = useState("0");
  const [reportDate, setReportDate] = useState("");
  const [report, setReport] = useState(null);

  async function refreshList(nextFilters = filters) {
    try {
      const [healthData, ordersData] = await Promise.all([fetchHealth(), fetchOrders(nextFilters)]);
      setToday(healthData.today);
      setOrders(ordersData.orders);
      return healthData.today;
    } catch (err) {
      setBanner({ type: "err", text: err.message });
      return null;
    }
  }

  async function loadReportFor(dateStr) {
    if (!dateStr) return;
    try {
      const data = await fetchDailyReport(dateStr);
      setReport(data);
    } catch (err) {
      setBanner({ type: "err", text: err.message });
      setReport(null);
    }
  }

  useEffect(() => {
    let active = true;
    (async () => {
      const currentToday = await refreshList({ status: "", date: "" });
      if (active && currentToday) {
        const defaultOrderDate = addDays(currentToday, 2);
        const defaultReportDate = addDays(currentToday, -1);
        setForm((prev) => ({ ...prev, deliveryDate: prev.deliveryDate || defaultOrderDate }));
        setReportDate((prev) => prev || defaultReportDate);
        loadReportFor(defaultReportDate);
      }
    })();

    fetchMenuItems()
      .then((data) => {
        if (!active) return;
        const items = data.menuItems || [];
        setMenuItems(items);
        if (items.length > 0) {
          setForm((prev) => {
            const exists = items.some((item) => String(item.id) === String(prev.menuItemId));
            return exists ? prev : { ...prev, menuItemId: String(items[0].id) };
          });
        }
      })
      .catch((err) => {
        if (active) setBanner({ type: "err", text: err.message });
      });

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!editingOrder && !deliveringOrder && !historyPanel) return undefined;
    function onKeyDown(event) {
      if (event.key === "Escape") {
        setEditingOrder(null);
        setDeliveringOrder(null);
        setHistoryPanel(null);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [editingOrder, deliveringOrder, historyPanel]);

  const selectedMenuItem = useMemo(
    () => menuItems.find((item) => String(item.id) === String(form.menuItemId)) || null,
    [menuItems, form.menuItemId]
  );

  const previewCreateAmount = useMemo(() => {
    const qty = Number(form.quantity);
    if (!selectedMenuItem || !Number.isFinite(qty) || qty <= 0) return 0;
    return Math.floor(qty) * selectedMenuItem.unitPrice;
  }, [selectedMenuItem, form.quantity]);

  const kpi = useMemo(() => {
    const totalBoxes = orders.reduce((sum, o) => sum + o.quantity, 0);
    const pendingCount = orders.filter((o) => o.status === "PENDING").length;
    const readyTodayCount = orders.filter(
      (o) => o.status === "CONFIRMED" && today && o.deliveryDate === today
    ).length;
    const deliveredOrders = orders.filter((o) => o.status === "DELIVERED");
    const deliveredRevenue = deliveredOrders.reduce((sum, o) => sum + (o.totalAmount || 0), 0);
    return {
      orderCount: orders.length,
      totalBoxes,
      pendingCount,
      readyTodayCount,
      deliveredCount: deliveredOrders.length,
      deliveredRevenue,
    };
  }, [orders, today]);

  const increasePreview = useMemo(() => {
    if (!editingOrder) return null;
    const parsed = Number(newQuantity);
    const added = Number.isInteger(parsed) ? parsed - editingOrder.quantity : 0;
    if (added <= 0) return { added: 0, fee: 0, valid: false };
    return {
      added,
      fee: estimateAddedFee(editingOrder.unitPrice, added),
      valid: added <= 30,
    };
  }, [editingOrder, newQuantity]);

  const deliveryPreview = useMemo(() => {
    if (!deliveringOrder) return null;
    const subtotal = deliveringOrder.baseAmount + deliveringOrder.addedAmount;
    const parsedLate = lateMinutes === "" ? 0 : Number(lateMinutes);
    return {
      subtotal,
      ...estimateDeliveryFees(subtotal, parsedLate),
    };
  }, [deliveringOrder, lateMinutes]);

  async function handleCreate(event) {
    event.preventDefault();
    try {
      const data = await createOrder({
        ...form,
        menuItemId: Number(form.menuItemId),
        quantity: Number(form.quantity),
      });
      setBanner({
        type: "ok",
        text: `Đã tạo đơn #${data.order.id} (${data.order.quantity} suất · ${money(data.order.baseAmount)})`,
      });
      setForm((prev) => ({
        ...prev,
        companyName: "",
        quantity: "10",
        deliveryDate: today ? addDays(today, 2) : prev.deliveryDate,
      }));
      await refreshList();
    } catch (err) {
      setBanner({ type: "err", text: err.message });
    }
  }

  async function handleConfirm(orderId) {
    try {
      await confirmOrder(orderId);
      setBanner({ type: "ok", text: `Đã xác nhận đơn #${orderId}` });
      await refreshList();
    } catch (err) {
      setBanner({ type: "err", text: err.message });
    }
  }

  function openIncreaseQuantity(order) {
    setDeliveringOrder(null);
    setHistoryPanel(null);
    setEditingOrder(order);
    setNewQuantity(String(order.quantity + 1));
  }

  async function handleIncreaseQuantity(event) {
    event.preventDefault();
    if (!editingOrder) return;
    try {
      const parsed = Number(newQuantity);
      const data = await changeOrderQuantity(editingOrder.id, parsed);
      setBanner({
        type: "ok",
        text: `Đã tăng suất đơn #${editingOrder.id} lên ${data.order.quantity} suất (phí lần này: ${money(data.fee)})`,
      });
      setHistoryPanel({ order: data.order, history: data.history });
      setEditingOrder(null);
      setNewQuantity("");
      await refreshList();
    } catch (err) {
      setBanner({ type: "err", text: err.message });
    }
  }

  async function handleShowHistory(orderId) {
    try {
      const data = await fetchOrderDetail(orderId);
      setEditingOrder(null);
      setDeliveringOrder(null);
      setHistoryPanel({ order: data.order, history: data.history });
    } catch (err) {
      setBanner({ type: "err", text: err.message });
    }
  }

  function openDeliverOrder(order) {
    setEditingOrder(null);
    setHistoryPanel(null);
    setDeliveringOrder(order);
    setLateMinutes("0");
  }

  async function handleDeliverOrder(event) {
    event.preventDefault();
    if (!deliveringOrder) return;
    try {
      const parsedLate = lateMinutes === "" ? 0 : Number(lateMinutes);
      const data = await deliverOrder(deliveringOrder.id, parsedLate);
      setBanner({
        type: "ok",
        text: `Đã giao đơn #${deliveringOrder.id} (phí DV: ${money(data.order.serviceFee)}, VAT: ${money(data.order.vatAmount)}, tổng: ${money(data.order.totalAmount)})`,
      });
      const deliveredDate = data.order.deliveryDate;
      setDeliveringOrder(null);
      setLateMinutes("0");
      await refreshList();
      if (reportDate && reportDate === deliveredDate) {
        await loadReportFor(reportDate);
      }
    } catch (err) {
      setBanner({ type: "err", text: err.message });
    }
  }

  async function handleLoadReport(event) {
    event.preventDefault();
    await loadReportFor(reportDate);
  }

  function applyFilters(next) {
    setFilters(next);
    refreshList(next);
  }

  function changeFilter(field, value) {
    applyFilters({ ...filters, [field]: value });
  }

  const hasFilters = Boolean(filters.status || filters.date);

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand">
          <div className="brand-mark">
            <Icon name="box" size={24} />
          </div>
          <div>
            <h1>CateringBox</h1>
            <p className="brand-subtitle">Hệ thống quản lý đơn đặt suất ăn doanh nghiệp</p>
          </div>
        </div>
        <div className="topbar-actions">
          <div className="system-date-pill num">
            <span className="pulse-dot" />
            <span>Ngày hệ thống: {today || "..."}</span>
          </div>
          <button
            type="button"
            className="btn btn-outline"
            onClick={() => {
              refreshList();
              if (reportDate) loadReportFor(reportDate);
            }}
          >
            <Icon name="refresh" size={15} />
            Làm mới
          </button>
        </div>
      </header>

      {banner && (
        <div className={`banner ${banner.type}`} role="alert">
          <div className="banner-content">
            <Icon name={banner.type === "ok" ? "check" : "alert"} size={18} />
            <span>{banner.text}</span>
          </div>
          <button
            type="button"
            className="icon-close-btn"
            aria-label="Đóng thông báo"
            onClick={() => setBanner(null)}
          >
            <Icon name="close" size={16} />
          </button>
        </div>
      )}

      <section className="kpi-grid" aria-label="Tổng quan nhanh">
        <div className="kpi-card">
          <div className="kpi-head">
            <span className="kpi-label">Đơn đang hiển thị</span>
            <span className="kpi-icon teal"><Icon name="box" size={17} /></span>
          </div>
          <div className="kpi-value num">{kpi.orderCount}</div>
          <div className="kpi-sub num">Tổng {kpi.totalBoxes.toLocaleString("vi-VN")} suất ăn</div>
        </div>

        <button
          type="button"
          className="kpi-card clickable"
          onClick={() => applyFilters({ status: "PENDING", date: "" })}
          title="Lọc nhanh các đơn chờ xác nhận"
        >
          <div className="kpi-head">
            <span className="kpi-label">Chờ xác nhận</span>
            <span className="kpi-icon amber"><Icon name="clock" size={17} /></span>
          </div>
          <div className="kpi-value num">{kpi.pendingCount}</div>
          <div className="kpi-sub">Bấm để lọc đơn PENDING</div>
        </button>

        <button
          type="button"
          className="kpi-card clickable"
          onClick={() => {
            if (today) applyFilters({ status: "CONFIRMED", date: today });
          }}
          title="Lọc nhanh các đơn cần giao hôm nay"
        >
          <div className="kpi-head">
            <span className="kpi-label">Cần giao hôm nay</span>
            <span className="kpi-icon blue"><Icon name="truck" size={17} /></span>
          </div>
          <div className="kpi-value num">{kpi.readyTodayCount}</div>
          <div className="kpi-sub">Đã xác nhận · giao {today || "..."}</div>
        </button>

        <div className="kpi-card">
          <div className="kpi-head">
            <span className="kpi-label">Đã giao trong danh sách</span>
            <span className="kpi-icon green"><Icon name="check" size={17} /></span>
          </div>
          <div className="kpi-value num">{kpi.deliveredCount}</div>
          <div className="kpi-sub num">Tổng {money(kpi.deliveredRevenue)}</div>
        </div>
      </section>

      {menuItems.length > 0 && (
        <section className="menu-strip" aria-label="Thực đơn hiện có">
          <div className="menu-strip-title">
            <Icon name="utensils" size={14} />
            Thực đơn & giới hạn suất mỗi ngày
          </div>
          <div className="menu-chips">
            {menuItems.map((item) => (
              <div
                key={item.id}
                className={`menu-chip ${String(form.menuItemId) === String(item.id) ? "active" : ""}`}
              >
                <div className="menu-chip-name" title={item.name}>{item.name}</div>
                <div className="menu-chip-meta num">
                  <span>{money(item.unitPrice)}</span>
                  <span>Tối đa {item.dailyLimit}/ngày</span>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      <section className="workspace-grid">
        <div className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">
                <Icon name="plus" size={18} />
                Tạo đơn suất ăn
              </h2>
              <p className="card-subtitle">Tối thiểu 5 suất, ngày giao phải sau ngày hệ thống</p>
            </div>
          </div>
          <form className="form-grid" onSubmit={handleCreate}>
            <div className="field">
              <label htmlFor="create-menu-item">Món ăn</label>
              <select
                id="create-menu-item"
                name="menuItemId"
                value={form.menuItemId}
                onChange={(e) => setForm({ ...form, menuItemId: e.target.value })}
              >
                {menuItems.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name} ({money(item.unitPrice)}/suất · {item.dailyLimit}/ngày)
                  </option>
                ))}
              </select>
            </div>

            <div className="field">
              <label htmlFor="create-company-name">Tên công ty</label>
              <input
                id="create-company-name"
                name="companyName"
                placeholder="VD: Công ty ABC"
                value={form.companyName}
                onChange={(e) => setForm({ ...form, companyName: e.target.value })}
              />
            </div>

            <div className="field">
              <label htmlFor="create-delivery-date">Ngày giao</label>
              <input
                id="create-delivery-date"
                name="deliveryDate"
                type="date"
                value={form.deliveryDate}
                onChange={(e) => setForm({ ...form, deliveryDate: e.target.value })}
              />
            </div>

            <div className="field">
              <label htmlFor="create-quantity">Số suất</label>
              <input
                id="create-quantity"
                name="quantity"
                type="number"
                min="5"
                value={form.quantity}
                onChange={(e) => setForm({ ...form, quantity: e.target.value })}
              />
            </div>

            <div className="form-preview">
              <span>
                Đơn giá: <strong className="num">{selectedMenuItem ? money(selectedMenuItem.unitPrice) : "-"}</strong>
                {selectedMenuItem ? ` · Tối đa ${selectedMenuItem.dailyLimit} suất/ngày` : ""}
              </span>
              <span className="form-preview-amount num">
                Tạm tính: {money(previewCreateAmount)}
              </span>
            </div>

            <div className="form-actions">
              <button type="submit" className="btn btn-primary">
                <Icon name="plus" size={15} />
                Tạo đơn
              </button>
            </div>
          </form>
        </div>

        <div className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">
                <Icon name="chart" size={18} />
                Báo cáo theo ngày giao
              </h2>
              <p className="card-subtitle">Tổng hợp các đơn đã giao (DELIVERED)</p>
            </div>
          </div>

          <form className="report-form" onSubmit={handleLoadReport}>
            <div className="field">
              <label htmlFor="report-date">Ngày xem báo cáo</label>
              <input
                id="report-date"
                name="reportDate"
                type="date"
                aria-label="Ngày xem báo cáo"
                value={reportDate}
                onChange={(e) => setReportDate(e.target.value)}
              />
            </div>
            <button type="submit" className="btn btn-primary">
              <Icon name="chart" size={15} />
              Xem báo cáo
            </button>
          </form>

          {report ? (
            <>
              <div className="report-metrics">
                <div className="report-metric">
                  <div className="report-metric-label">Số đơn đã giao</div>
                  <div className="report-metric-value num">{report.deliveredOrderCount}</div>
                </div>
                <div className="report-metric">
                  <div className="report-metric-label">Tổng số suất đã giao</div>
                  <div className="report-metric-value num">{report.totalDeliveredBoxes}</div>
                </div>
                <div className="report-metric">
                  <div className="report-metric-label">Tổng giới hạn/ngày</div>
                  <div className="report-metric-value num">{report.totalDailyLimit}</div>
                </div>
                <div className="report-metric">
                  <div className="report-metric-label">Doanh thu</div>
                  <div className="report-metric-value accent num">{money(report.totalRevenue)}</div>
                </div>
              </div>
              <div className="progress-block">
                <div className="progress-head num">
                  <span>Tỷ lệ lấp đầy ({report.date})</span>
                  <span>{report.fillRatePercent}%</span>
                </div>
                <div className="progress-track">
                  <div
                    className="progress-fill"
                    style={{ width: `${Math.min(100, Math.max(0, report.fillRatePercent))}%` }}
                  />
                </div>
              </div>
            </>
          ) : (
            <div className="empty-box">Chọn ngày và bấm &ldquo;Xem báo cáo&rdquo; để hiển thị số liệu.</div>
          )}
        </div>
      </section>

      <section className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">
              Danh sách đơn đặt suất ăn
              <span className="orders-count-pill num">{orders.length} đơn</span>
            </h2>
            <p className="card-subtitle">Theo dõi trạng thái, tăng suất có lịch sử và hoàn tất giao hàng</p>
          </div>
          <div className="filter-bar">
            <div className="field filter-field">
              <label htmlFor="filter-status">Trạng thái</label>
              <select
                id="filter-status"
                name="filterStatus"
                value={filters.status}
                onChange={(e) => changeFilter("status", e.target.value)}
              >
                <option value="">Tất cả trạng thái</option>
                {Object.entries(STATUS_LABELS).map(([value, label]) => (
                  <option key={value} value={value}>{label}</option>
                ))}
              </select>
            </div>
            <div className="field filter-field">
              <label htmlFor="filter-date">Ngày giao</label>
              <input
                id="filter-date"
                name="filterDate"
                type="date"
                aria-label="Lọc theo ngày giao"
                value={filters.date}
                onChange={(e) => changeFilter("date", e.target.value)}
              />
            </div>
            {today && (
              <button
                type="button"
                className="btn btn-outline"
                onClick={() => changeFilter("date", today)}
              >
                Hôm nay
              </button>
            )}
            {filters.date && (
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => changeFilter("date", "")}
              >
                Xóa lọc ngày
              </button>
            )}
            {hasFilters && (
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => applyFilters({ status: "", date: "" })}
              >
                Xóa tất cả lọc
              </button>
            )}
          </div>
        </div>

        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>ID</th>
                <th>Món & Công ty</th>
                <th>Ngày giao</th>
                <th>Số suất</th>
                <th>Tiền hàng / Thanh toán</th>
                <th>Trạng thái</th>
                <th>Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {orders.length === 0 ? (
                <tr>
                  <td colSpan={7}>
                    <div className="empty-box">Không có đơn nào khớp bộ lọc hiện tại.</div>
                  </td>
                </tr>
              ) : (
                orders.map((order) => {
                  const isToday = Boolean(today && order.deliveryDate === today);
                  const subtotal = order.baseAmount + order.addedAmount;
                  return (
                    <tr key={order.id}>
                      <td className="order-id num">#{order.id}</td>
                      <td>
                        <div className="cell-primary">{order.companyName}</div>
                        <div className="cell-sub">{order.menuItem?.name}</div>
                      </td>
                      <td className="num">
                        {order.deliveryDate}
                        {isToday && <span className="today-tag">Hôm nay</span>}
                      </td>
                      <td className="num">
                        <div className="cell-primary">{order.quantity} suất</div>
                        {order.modifyCount > 0 && (
                          <div className="cell-sub">Đã tăng {order.modifyCount}/2 lần</div>
                        )}
                      </td>
                      <td className="num">
                        <div className="cell-primary">{money(subtotal)}</div>
                        {order.status === "DELIVERED" ? (
                          <div className="money-breakdown">
                            Phí DV {money(order.serviceFee)} · VAT {money(order.vatAmount)} ·{" "}
                            <span className="money-total">{money(order.totalAmount)}</span>
                          </div>
                        ) : order.addedAmount > 0 ? (
                          <div className="cell-sub">Gồm tăng suất +{money(order.addedAmount)}</div>
                        ) : (
                          <div className="cell-sub">Đơn giá {money(order.unitPrice)}/suất</div>
                        )}
                      </td>
                      <td>
                        <span className={`status-badge ${order.status}`}>
                          <span className="status-dot" />
                          {STATUS_LABELS[order.status] || order.status}
                        </span>
                      </td>
                      <td>
                        <div className="action-group">
                          {order.status === "PENDING" && (
                            <button
                              type="button"
                              className="btn btn-sm btn-blue"
                              onClick={() => handleConfirm(order.id)}
                            >
                              <Icon name="check" size={13} />
                              Xác nhận
                            </button>
                          )}
                          {(order.status === "PENDING" || order.status === "CONFIRMED") && (
                            <button
                              type="button"
                              className="btn btn-sm btn-outline"
                              onClick={() => openIncreaseQuantity(order)}
                            >
                              <Icon name="plus" size={13} />
                              Tăng suất
                            </button>
                          )}
                          {order.status === "CONFIRMED" && isToday && (
                            <button
                              type="button"
                              className="btn btn-sm btn-success"
                              onClick={() => openDeliverOrder(order)}
                            >
                              <Icon name="truck" size={13} />
                              Giao đơn
                            </button>
                          )}
                          <button
                            type="button"
                            className="btn btn-sm btn-ghost"
                            onClick={() => handleShowHistory(order.id)}
                          >
                            <Icon name="history" size={13} />
                            Lịch sử
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {editingOrder && (
        <div
          className="modal-backdrop"
          role="presentation"
          onClick={() => setEditingOrder(null)}
        >
          <div
            className="modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="increase-modal-title"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-header">
              <div>
                <h3 id="increase-modal-title" className="modal-title">
                  Tăng số suất cho đơn #{editingOrder.id}
                </h3>
                <p className="modal-subtitle">
                  {editingOrder.companyName} · {editingOrder.menuItem?.name}
                </p>
              </div>
              <button
                type="button"
                className="icon-close-btn"
                aria-label="Đóng"
                onClick={() => setEditingOrder(null)}
              >
                <Icon name="close" size={18} />
              </button>
            </div>
            <form onSubmit={handleIncreaseQuantity}>
              <div className="modal-body">
                <div className="info-grid">
                  <div className="info-tile">
                    <div className="info-tile-label">Hiện tại</div>
                    <div className="info-tile-value num">{editingOrder.quantity} suất</div>
                  </div>
                  <div className="info-tile">
                    <div className="info-tile-label">Số lần đã tăng</div>
                    <div className="info-tile-value num">{editingOrder.modifyCount}/2 lần</div>
                  </div>
                  <div className="info-tile">
                    <div className="info-tile-label">Đơn giá chốt</div>
                    <div className="info-tile-value num">{money(editingOrder.unitPrice)}</div>
                  </div>
                </div>

                <div className="field">
                  <label htmlFor="increase-new-quantity">Số suất mới</label>
                  <input
                    id="increase-new-quantity"
                    name="newQuantity"
                    type="number"
                    aria-label="Số suất mới"
                    value={newQuantity}
                    onChange={(e) => setNewQuantity(e.target.value)}
                  />
                </div>

                <div className="quick-chips">
                  {[5, 10, 15].map((delta) => (
                    <button
                      key={delta}
                      type="button"
                      className="btn btn-sm btn-outline num"
                      onClick={() => setNewQuantity(String(editingOrder.quantity + delta))}
                    >
                      +{delta} suất
                    </button>
                  ))}
                </div>

                {increasePreview && increasePreview.added > 0 && (
                  <div className="estimate-box">
                    <div className="estimate-row num">
                      <span>Số suất thêm (tối đa 30 suất/lần)</span>
                      <strong>+{increasePreview.added} suất</strong>
                    </div>
                    <div className="estimate-row num">
                      <span>10 suất đầu: 100% · Từ suất 11: 90%</span>
                      <span>
                        {Math.min(increasePreview.added, 10)} /{" "}
                        {Math.max(increasePreview.added - 10, 0)} suất
                      </span>
                    </div>
                    <div className="estimate-row total num">
                      <span>Phí tăng suất ước tính</span>
                      <span>{money(increasePreview.fee)}</span>
                    </div>
                  </div>
                )}
              </div>
              <div className="modal-footer">
                <button
                  type="button"
                  className="btn btn-outline"
                  onClick={() => setEditingOrder(null)}
                >
                  Đóng
                </button>
                <button type="submit" className="btn btn-primary">
                  Lưu tăng suất
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {deliveringOrder && (
        <div
          className="modal-backdrop"
          role="presentation"
          onClick={() => setDeliveringOrder(null)}
        >
          <div
            className="modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="deliver-modal-title"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-header">
              <div>
                <h3 id="deliver-modal-title" className="modal-title">
                  Giao đơn #{deliveringOrder.id}
                </h3>
                <p className="modal-subtitle">
                  {deliveringOrder.companyName} · Ngày giao {deliveringOrder.deliveryDate}
                </p>
              </div>
              <button
                type="button"
                className="icon-close-btn"
                aria-label="Đóng"
                onClick={() => setDeliveringOrder(null)}
              >
                <Icon name="close" size={18} />
              </button>
            </div>
            <form onSubmit={handleDeliverOrder}>
              <div className="modal-body">
                <div className="field">
                  <label htmlFor="deliver-late-minutes">Số phút giao trễ (≥ 30 phút miễn phí dịch vụ)</label>
                  <input
                    id="deliver-late-minutes"
                    name="lateMinutes"
                    type="number"
                    min="0"
                    aria-label="Số phút giao trễ"
                    value={lateMinutes}
                    onChange={(e) => setLateMinutes(e.target.value)}
                  />
                </div>

                <div className="quick-chips">
                  {[0, 15, 29, 30].map((mins) => (
                    <button
                      key={mins}
                      type="button"
                      className="btn btn-sm btn-outline num"
                      onClick={() => setLateMinutes(String(mins))}
                    >
                      {mins === 0 ? "Đúng giờ (0p)" : `Trễ ${mins}p`}
                    </button>
                  ))}
                </div>

                {deliveryPreview && (
                  <div className="estimate-box">
                    <div className="estimate-row num">
                      <span>Tạm tính (tiền suất + tăng suất)</span>
                      <strong>{money(deliveryPreview.subtotal)}</strong>
                    </div>
                    <div className="estimate-row num">
                      <span>
                        Phí dịch vụ (5%, làm tròn lên nghìn)
                        {deliveryPreview.waived && <span className="waiver-tag">Miễn phí trễ ≥ 30p</span>}
                        {deliveryPreview.capped && <span className="waiver-tag">Trần 150.000</span>}
                      </span>
                      <span>{money(deliveryPreview.serviceFee)}</span>
                    </div>
                    <div className="estimate-row num">
                      <span>VAT (8% trên tạm tính + phí DV)</span>
                      <span>{money(deliveryPreview.vatAmount)}</span>
                    </div>
                    <div className="estimate-row total num">
                      <span>Tổng tiền dự kiến</span>
                      <span>{money(deliveryPreview.totalAmount)}</span>
                    </div>
                  </div>
                )}
              </div>
              <div className="modal-footer">
                <button
                  type="button"
                  className="btn btn-outline"
                  onClick={() => setDeliveringOrder(null)}
                >
                  Đóng
                </button>
                <button type="submit" className="btn btn-primary">
                  Xác nhận giao đơn
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {historyPanel && (
        <div
          className="modal-backdrop"
          role="presentation"
          onClick={() => setHistoryPanel(null)}
        >
          <div
            className="modal modal-wide"
            role="dialog"
            aria-modal="true"
            aria-labelledby="history-modal-title"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-header">
              <div>
                <h3 id="history-modal-title" className="modal-title">
                  Lịch sử tăng suất đơn #{historyPanel.order.id} ({historyPanel.order.companyName})
                </h3>
                <p className="modal-subtitle">
                  {historyPanel.order.menuItem?.name} · Số suất hiện tại: {historyPanel.order.quantity} · Đã tăng{" "}
                  {historyPanel.order.modifyCount}/2 lần
                </p>
              </div>
              <button
                type="button"
                className="icon-close-btn"
                aria-label="Đóng"
                onClick={() => setHistoryPanel(null)}
              >
                <Icon name="close" size={18} />
              </button>
            </div>
            <div className="modal-body">
              {historyPanel.history.length === 0 ? (
                <div className="empty-box">Chưa có lần tăng suất nào được ghi nhận.</div>
              ) : (
                <div className="table-wrap">
                  <table className="modal-table">
                    <thead>
                      <tr>
                        <th>Lần</th>
                        <th>Số suất cũ</th>
                        <th>Số suất mới</th>
                        <th>Số suất thêm</th>
                        <th>Phí</th>
                        <th>Ngày thực hiện</th>
                      </tr>
                    </thead>
                    <tbody>
                      {historyPanel.history.map((log, index) => (
                        <tr key={log.id}>
                          <td className="num">{index + 1}</td>
                          <td className="num">{log.oldQuantity}</td>
                          <td className="num">{log.newQuantity}</td>
                          <td className="num">+{log.addedBoxes}</td>
                          <td className="num money-total">{money(log.fee)}</td>
                          <td className="num">{log.createdAt}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
            <div className="modal-footer">
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => setHistoryPanel(null)}
              >
                Đóng
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
