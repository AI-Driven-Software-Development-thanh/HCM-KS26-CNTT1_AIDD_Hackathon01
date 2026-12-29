import { useEffect, useState } from "react";
import {
  changeOrderQuantity,
  confirmOrder,
  createOrder,
  fetchHealth,
  fetchMenuItems,
  fetchOrderDetail,
  fetchOrders,
} from "./api/ordersApi";

const INITIAL_FORM = {
  menuItemId: "1",
  companyName: "",
  deliveryDate: "2026-12-18",
  quantity: "10",
};

const STATUS_LABELS = {
  PENDING: "Chờ xác nhận",
  CONFIRMED: "Đã xác nhận",
  DELIVERED: "Đã giao",
  CANCELLED: "Đã huỷ",
};

const money = (value) => `${Number(value || 0).toLocaleString("vi-VN")} VND`;

export default function App() {
  const [today, setToday] = useState("...");
  const [menuItems, setMenuItems] = useState([]);
  const [orders, setOrders] = useState([]);
  const [form, setForm] = useState(INITIAL_FORM);
  const [filters, setFilters] = useState({ status: "", date: "" });
  const [banner, setBanner] = useState(null);
  const [editingOrder, setEditingOrder] = useState(null);
  const [newQuantity, setNewQuantity] = useState("");
  const [historyPanel, setHistoryPanel] = useState(null);

  async function refreshList(nextFilters = filters) {
    try {
      const [healthData, ordersData] = await Promise.all([fetchHealth(), fetchOrders(nextFilters)]);
      setToday(healthData.today);
      setOrders(ordersData.orders);
    } catch (err) {
      setBanner({ type: "err", text: err.message });
    }
  }

  useEffect(() => {
    refreshList();
    fetchMenuItems()
      .then((data) => setMenuItems(data.menuItems))
      .catch((err) => setBanner({ type: "err", text: err.message }));
  }, []);

  async function handleCreate(event) {
    event.preventDefault();
    try {
      const data = await createOrder({ ...form, menuItemId: Number(form.menuItemId), quantity: Number(form.quantity) });
      setBanner({ type: "ok", text: `Đã tạo đơn #${data.order.id}` });
      setForm(INITIAL_FORM);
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
      setHistoryPanel({ order: data.order, history: data.history });
    } catch (err) {
      setBanner({ type: "err", text: err.message });
    }
  }

  function changeFilter(field, value) {
    const next = { ...filters, [field]: value };
    setFilters(next);
    refreshList(next);
  }

  return (
    <div>
      <h1>CateringBox</h1>
      <div className="meta">Đặt suất ăn cho công ty · Ngày hệ thống: {today}</div>

      {banner && <div className={`banner ${banner.type}`}>{banner.text}</div>}

      <div className="card">
        <h3>Tạo đơn suất ăn</h3>
        <form className="form-grid" onSubmit={handleCreate}>
          <select value={form.menuItemId} onChange={(e) => setForm({ ...form, menuItemId: e.target.value })}>
            {menuItems.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name} ({money(item.unitPrice)}/suất, {item.dailyLimit} suất/ngày)
              </option>
            ))}
          </select>
          <input
            placeholder="Tên công ty"
            value={form.companyName}
            onChange={(e) => setForm({ ...form, companyName: e.target.value })}
          />
          <span />
          <label>
            Ngày giao <input type="date" value={form.deliveryDate} onChange={(e) => setForm({ ...form, deliveryDate: e.target.value })} />
          </label>
          <label>
            Số suất <input type="number" min="5" value={form.quantity} onChange={(e) => setForm({ ...form, quantity: e.target.value })} />
          </label>
          <button type="submit">Tạo đơn</button>
        </form>
      </div>

      {editingOrder && (
        <div className="card">
          <h3>Tăng số suất cho đơn #{editingOrder.id} ({editingOrder.companyName})</h3>
          <form className="filter-row" onSubmit={handleIncreaseQuantity}>
            <span>Hiện tại: <strong>{editingOrder.quantity}</strong> suất (đã tăng {editingOrder.modifyCount}/2 lần)</span>
            <input
              type="number"
              aria-label="Số suất mới"
              value={newQuantity}
              onChange={(e) => setNewQuantity(e.target.value)}
            />
            <button type="submit">Lưu tăng suất</button>
            <button type="button" className="secondary" onClick={() => setEditingOrder(null)}>
              Đóng
            </button>
          </form>
        </div>
      )}

      {historyPanel && (
        <div className="card">
          <div className="filter-row">
            <strong>Lịch sử tăng suất đơn #{historyPanel.order.id} ({historyPanel.order.companyName})</strong>
            <button type="button" className="secondary" onClick={() => setHistoryPanel(null)}>
              Đóng
            </button>
          </div>
          {historyPanel.history.length === 0 ? (
            <div>Chưa có lần tăng suất nào được ghi nhận.</div>
          ) : (
            <table>
              <thead>
                <tr>
                  <th>Lần</th><th>Số suất cũ</th><th>Số suất mới</th><th>Số suất thêm</th><th>Phí</th><th>Ngày thực hiện</th>
                </tr>
              </thead>
              <tbody>
                {historyPanel.history.map((log, index) => (
                  <tr key={log.id}>
                    <td>{index + 1}</td>
                    <td>{log.oldQuantity}</td>
                    <td>{log.newQuantity}</td>
                    <td>{log.addedBoxes}</td>
                    <td>{money(log.fee)}</td>
                    <td>{log.createdAt}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      <div className="card">
        <div className="filter-row">
          <select value={filters.status} onChange={(e) => changeFilter("status", e.target.value)}>
            <option value="">Tất cả trạng thái</option>
            {Object.entries(STATUS_LABELS).map(([value, label]) => (
              <option key={value} value={value}>{label}</option>
            ))}
          </select>
          <input
            type="date"
            aria-label="Lọc theo ngày giao"
            value={filters.date}
            onChange={(e) => changeFilter("date", e.target.value)}
          />
          {filters.date && (
            <button type="button" className="secondary" onClick={() => changeFilter("date", "")}>
              Xóa lọc ngày
            </button>
          )}
        </div>
        <table>
          <thead>
            <tr>
              <th>ID</th><th>Món</th><th>Công ty</th><th>Ngày giao</th><th>Số suất</th><th>Tiền suất + tăng suất</th><th>Trạng thái</th><th>Thao tác</th>
            </tr>
          </thead>
          <tbody>
            {orders.map((order) => (
              <tr key={order.id}>
                <td>{order.id}</td>
                <td>{order.menuItem?.name}</td>
                <td>{order.companyName}</td>
                <td>{order.deliveryDate}</td>
                <td>{order.quantity}</td>
                <td>{money(order.baseAmount + order.addedAmount)}</td>
                <td>{STATUS_LABELS[order.status] || order.status}</td>
                <td>
                  {order.status === "PENDING" && (
                    <button type="button" onClick={() => handleConfirm(order.id)} style={{ marginRight: 4 }}>
                      Xác nhận
                    </button>
                  )}
                  {(order.status === "PENDING" || order.status === "CONFIRMED") && (
                    <button type="button" className="secondary" onClick={() => openIncreaseQuantity(order)}>
                      Tăng suất
                    </button>
                  )}
                  <button type="button" className="secondary" onClick={() => handleShowHistory(order.id)}>
                    Lịch sử
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
