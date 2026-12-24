const $ = id => document.getElementById(id);
if (location.protocol === 'file:') {
  $('file-warning').hidden = false;
  $('login-form').hidden = true;
}
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const label = value => String(value).replaceAll('_', ' ').replace(/^./, c => c.toUpperCase());
const money = n => n == null ? 'On request' : new Intl.NumberFormat('en-ET').format(n) + ' ETB';
const statuses = ['pending_verification', 'confirmed', 'out_for_delivery', 'ready_for_pickup', 'completed', 'cancelled'];
const next = { pending_verification: ['confirmed', 'cancelled'], confirmed: ['out_for_delivery', 'ready_for_pickup', 'cancelled'], out_for_delivery: ['completed', 'cancelled'], ready_for_pickup: ['completed', 'cancelled'] };
let token = '', page = 'orders', orderPage = 1, filter = '', search = '', noticeTimer;
function notify(message) {
  $('notice').textContent = message;
  $('notice').hidden = false;
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => { $('notice').hidden = true; }, 4500);
}
async function api(path, method = 'GET', body) {
  const response = await fetch('/api/v1' + path, { method, headers: {
    ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
    ...(token ? { Authorization: 'Bearer ' + token } : {})
  }, ...(body !== undefined ? { body: JSON.stringify(body) } : {}) }).catch(() => {
    throw new Error('Backend is unavailable. Run start-admin.cmd to open the hosted console.');
  });
  const data = response.status === 204 ? null : await response.json();
  if (!response.ok) {
    if (response.status === 401 && path !== '/admin/login') signOut();
    throw new Error(data?.error?.message || 'Request failed.');
  }
  return data;
}
const run = fn => async event => {
  event?.preventDefault();
  try { await fn(event); } catch (err) { notify(err.message); }
};
function signOut() {
  token = ''; $('login').hidden = false; $('content').hidden = true; $('logout').hidden = true;
  if ($('dialog').open) $('dialog').close();
}
function showDialog(title, html) {
  $('dialog-title').textContent = title; $('dialog-body').innerHTML = html;
  if (!$('dialog').open) $('dialog').showModal();
}
$('close').onclick = () => $('dialog').close();
$('logout').onclick = signOut;
$('login-form').onsubmit = run(async () => {
  const form = new FormData($('login-form'));
  const data = await api('/admin/login', 'POST', Object.fromEntries(form));
  token = data.token; $('login-form').reset(); $('login').hidden = true; $('logout').hidden = false;
  await render('orders');
});
$('nav').onclick = run(async e => {
  const target = e.target.closest('[data-page]');
  if (!target) return;
  if (!token) { notify('Sign in to access the workspace.'); return; }
  await render(target.dataset.page);
});
function head(title, subtitle, action = '') {
  return '<div class="page-head"><div><p class="eyebrow">STORE MANAGEMENT</p><h1>' + title + '</h1><p class="muted">' + subtitle + '</p></div>' + action + '</div>';
}
function table(headers, rows) {
  return '<div class="table-wrap"><table><thead><tr>' + headers.map(h => '<th>' + h + '</th>').join('') + '</tr></thead><tbody>' +
    (rows.length ? rows.join('') : '<tr><td colspan="' + headers.length + '" class="empty">No records found.</td></tr>') + '</tbody></table></div>';
}
const badge = status => '<span class="badge">' + esc(label(status)) + '</span>';
async function render(which = page) {
  page = which;
  document.querySelectorAll('[data-page]').forEach(b => b.classList.toggle('active', b.dataset.page === page));
  $('content').hidden = false;
  if (page === 'orders') return orders();
  if (page === 'devices') return devices();
  if (page === 'payments') return payments();
  return settings();
}
async function orders() {
  const params = new URLSearchParams({ page: orderPage, limit: 20, ...(filter ? { status: filter } : {}), ...(search ? { search } : {}) });
  const data = await api('/admin/orders?' + params);
  const stats = '<div class="stats">' + statuses.map(s => '<div class="stat"><strong>' + data.counts[s] + '</strong><span>' + esc(label(s)) + '</span></div>').join('') + '</div>';
  const toolbar = '<form id="filters" class="toolbar"><input name="search" placeholder="Search name, phone or order" value="' + esc(search) + '"><select name="status"><option value="">All statuses</option>' +
    statuses.map(s => '<option value="' + s + '"' + (s === filter ? ' selected' : '') + '>' + esc(label(s)) + '</option>').join('') + '</select><button class="primary">Apply</button></form>';
  const rows = data.orders.map(o => '<tr><td>' + esc(o.orderNumber) + '</td><td>' + esc(o.customerName) + '</td><td>' + esc(o.size) + ' × ' + o.quantity + '</td><td>' + money(o.total) + '</td><td>' + badge(o.status) + '</td><td><button data-order="' + esc(o.orderNumber) + '">View</button></td></tr>');
  $('content').innerHTML = head('Orders', 'Review and update customer orders.') + stats + '<div class="panel">' + toolbar +
    table(['Order', 'Customer', 'Device', 'Total', 'Status', ''], rows) + '<div class="pager"><button id="prev" ' + (orderPage <= 1 ? 'disabled' : '') + '>Previous</button><span>Page ' + orderPage + ' of ' + data.totalPages + '</span><button id="next" ' + (orderPage >= data.totalPages ? 'disabled' : '') + '>Next</button></div></div>';
  $('filters').onsubmit = run(async () => { const f = new FormData($('filters')); search = f.get('search'); filter = f.get('status'); orderPage = 1; await orders(); });
  $('prev').onclick = run(async () => { orderPage--; await orders(); });
  $('next').onclick = run(async () => { orderPage++; await orders(); });
  $('content').querySelectorAll('[data-order]').forEach(b => { b.onclick = run(() => orderDetail(b.dataset.order)); });
}
async function orderDetail(number) {
  const o = await api('/admin/orders/' + encodeURIComponent(number));
  const choices = (next[o.status] || []).filter(s => !(s === 'out_for_delivery' && o.fulfilment !== 'delivery') && !(s === 'ready_for_pickup' && o.fulfilment !== 'pickup'));
  const lines = [
    'Customer · ' + o.customer.fullName, 'Phone · ' + o.customer.phone, 'Telegram · ' + (o.customer.telegramUsername || '—'),
    'Fulfilment · ' + label(o.fulfilment), 'Location · ' + (o.address ? o.address.city + ', ' + o.address.details : o.pickupDate),
    'Installation help · ' + (o.installationHelp ? 'Yes' : 'No'), 'Device · ' + o.size + ' × ' + o.quantity,
    'Total · ' + money(o.total), 'Payment · ' + o.paymentMethod.name + ' / ' + o.paymentMethod.accountNumber,
    'Note · ' + (o.note || '—'), '', 'History', ...o.history.map(h => label(h.status) + ' · ' + new Date(h.at).toLocaleString())
  ];
  showDialog(number, badge(o.status) + '<p class="detail">' + esc(lines.join('\n')) + '</p>' +
    (choices.length ? '<form id="status-form"><label>Update status<select name="status">' + choices.map(s => '<option value="' + s + '">' + esc(label(s)) + '</option>').join('') + '</select></label><button class="primary">Save status</button></form>' : ''));
  if (choices.length) $('status-form').onsubmit = run(async () => {
    await api('/admin/orders/' + encodeURIComponent(number) + '/status', 'PATCH', Object.fromEntries(new FormData($('status-form'))));
    $('dialog').close(); notify('Order updated.'); await orders();
  });
}
const field = (name, title, value = '', type = 'text') => '<label>' + title + '<input name="' + name + '" type="' + type + '" value="' + esc(value) + '" ' + (type === 'number' ? 'min="0" step="any"' : 'required') + '></label>';
async function devices() {
  const { devices: rows } = await api('/admin/devices');
  $('content').innerHTML = head('Devices', 'Manage prices and available stock.', '<button id="add" class="primary">Add device</button>') +
    '<div class="panel">' + table(['Size', 'Price', 'Stock', 'Status', ''], rows.map(d =>
      '<tr><td>' + esc(d.size) + '</td><td>' + money(d.price) + '</td><td>' + d.quantity + '</td><td>' + badge(d.status) + '</td><td><button data-edit="' + esc(d.id) + '">Edit</button></td></tr>')) + '</div>';
  $('add').onclick = () => editDevice();
  $('content').querySelectorAll('[data-edit]').forEach(b => { b.onclick = () => editDevice(rows.find(d => d.id === b.dataset.edit)); });
}
function editDevice(d = {}) {
  const options = ['available', 'price_on_request', 'coming_soon'].map(s => '<option value="' + s + '"' + (s === d.status ? ' selected' : '') + '>' + esc(label(s)) + '</option>').join('');
  showDialog(d.id ? 'Edit device' : 'Add device', '<form id="edit-form">' + field('size', 'Size', d.size) + field('sizeInches', 'Size in inches', d.sizeInches, 'number') +
    field('price', 'Price in ETB (blank for request)', d.price, 'number') + field('quantity', 'Quantity', d.quantity ?? 0, 'number') +
    '<label>Status<select name="status">' + options + '</select></label><button class="primary">Save device</button></form>' + (d.id ? '<button id="remove" class="danger">Delete device</button>' : ''));
  $('edit-form').onsubmit = run(async () => {
    const f = Object.fromEntries(new FormData($('edit-form')));
    f.sizeInches = Number(f.sizeInches); f.quantity = Number(f.quantity); f.price = f.price === '' ? null : Number(f.price);
    await api('/admin/devices' + (d.id ? '/' + encodeURIComponent(d.id) : ''), d.id ? 'PUT' : 'POST', f);
    $('dialog').close(); notify('Device saved.'); await devices();
  });
  if (d.id) $('remove').onclick = run(async () => {
    if (!confirm('Delete this device?')) return;
    await api('/admin/devices/' + encodeURIComponent(d.id), 'DELETE'); $('dialog').close(); notify('Device deleted.'); await devices();
  });
}
async function payments() {
  const { paymentMethods: rows } = await api('/payment-methods');
  $('content').innerHTML = head('Payment methods', 'Manage accounts shown at checkout.', '<button id="add" class="primary">Add method</button>') +
    '<div class="panel">' + table(['Name', 'Account number', 'Account holder', ''], rows.map(p =>
      '<tr><td>' + esc(p.name) + '</td><td>' + esc(p.accountNumber) + '</td><td>' + esc(p.accountHolderName) + '</td><td><button data-edit="' + esc(p.id) + '">Edit</button></td></tr>')) + '</div>';
  $('add').onclick = () => editPayment();
  $('content').querySelectorAll('[data-edit]').forEach(b => { b.onclick = () => editPayment(rows.find(p => p.id === b.dataset.edit)); });
}
function editPayment(p = {}) {
  showDialog(p.id ? 'Edit payment method' : 'Add payment method', '<form id="edit-form">' + field('name', 'Name', p.name) +
    field('accountNumber', 'Account number', p.accountNumber) + field('accountHolderName', 'Account holder', p.accountHolderName) +
    '<button class="primary">Save method</button></form>' + (p.id ? '<button id="remove" class="danger">Delete method</button>' : ''));
  $('edit-form').onsubmit = run(async () => {
    await api('/admin/payment-methods' + (p.id ? '/' + encodeURIComponent(p.id) : ''), p.id ? 'PUT' : 'POST', Object.fromEntries(new FormData($('edit-form'))));
    $('dialog').close(); notify('Payment method saved.'); await payments();
  });
  if (p.id) $('remove').onclick = run(async () => {
    if (!confirm('Delete this payment method?')) return;
    await api('/admin/payment-methods/' + encodeURIComponent(p.id), 'DELETE'); $('dialog').close(); notify('Payment method deleted.'); await payments();
  });
}
async function settings() {
  const s = await api('/settings');
  $('content').innerHTML = head('Settings', 'Configure delivery and pickup information.') + '<div class="panel"><form id="settings-form" class="settings-form">' +
    field('deliveryFee', 'Delivery fee in ETB', s.deliveryFee, 'number') + field('pickupLocation', 'Pickup location', s.pickupLocation) +
    field('telegramUsername', 'Telegram username', s.telegramUsername) + '<button class="primary">Save settings</button></form></div>';
  $('settings-form').onsubmit = run(async () => {
    const f = Object.fromEntries(new FormData($('settings-form'))); f.deliveryFee = Number(f.deliveryFee);
    await api('/admin/settings', 'PUT', f); notify('Settings saved.');
  });
}
