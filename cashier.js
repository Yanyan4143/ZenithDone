const PRINT_SERVER_URL = 'http://localhost:4000'; // Change to your PC IP+port if needed

function getSession(){
    try {
        const raw = sessionStorage.getItem('session');
        if (!raw) return null;
        const session = JSON.parse(raw);
        if (!session || !session.role || !session.expiresAt) return null;
        if (Date.now() > session.expiresAt) return null;
        return session;
    } catch {
        return null;
    }
}

let cart = [];
let currentSearchTerm = '';
let currentCategoryFilter = 'all';
let pendingAddItem = null;

document.addEventListener('DOMContentLoaded', async function(){
    const session = getSession();
    if (!session || session.role !== 'cashier') {
        window.location.href = 'index.html';
        return;
    }
    await loadInventory();
    loadCart();
    await loadSalesHistory();
    setupSalesHistorySelection();

    document.getElementById('expense-form').addEventListener('submit', addExpense);
    document.getElementById('checkout-btn').addEventListener('click', checkout);
    document.getElementById('void-btn').addEventListener('click', voidSelected);
    const doneShiftBtn = document.getElementById('done-shift-btn');
    if (doneShiftBtn) {
        doneShiftBtn.addEventListener('click', doneShift);
    }
    const inventorySearch = document.getElementById('inventory-search');
    const categoryFilter = document.getElementById('inventory-category-filter');
    if (inventorySearch) {
        inventorySearch.addEventListener('input', handleInventorySearch);
    }
    if (categoryFilter) {
        categoryFilter.addEventListener('change', handleInventoryCategoryChange);
    }

    const proceedBtn = document.getElementById('add-to-cart-proceed-btn');
    if (proceedBtn) {
        proceedBtn.addEventListener('click', handleAddToCartProceed);
    }
});

window.logout = ()=>{
    try {
        sessionStorage.removeItem('session');
    } catch (err) {
        console.error('Failed to clear session', err);
    }
    window.location.href='index.html';
};

function showCashierNotification(message, type = 'info', duration = 3000){
    const container = document.getElementById('cashier-alert-container');
    if (!container) {
        alert(message);
        return;
    }

    // Quickly fade out any existing alerts when showing a new one
    Array.from(container.children).forEach(existing => {
        existing.classList.add('app-alert-fadeout');
        setTimeout(() => {
            if (existing.parentNode) existing.parentNode.removeChild(existing);
        }, 150);
    });

    const wrapper = document.createElement('div');
    wrapper.className = `app-alert app-alert-${type} mb-2`;
    wrapper.innerHTML = `
        <div class="app-alert-message">${message}</div>
        <button type="button" class="app-alert-close" aria-label="Close">&times;</button>
    `;
    container.appendChild(wrapper);

    const close = () => {
        wrapper.classList.add('app-alert-fadeout');
        setTimeout(() => {
            if (wrapper.parentNode) wrapper.parentNode.removeChild(wrapper);
        }, 150);
    };

    const closeBtn = wrapper.querySelector('.app-alert-close');
    if (closeBtn) {
        closeBtn.addEventListener('click', close);
    }

    if (duration && duration > 0) {
        setTimeout(close, duration);
    }
}

// --- Inventory ---
async function loadInventory(){
    const inventory = await getAllInventory();

    // populate category filter options dynamically from inventory
    const categorySelect = document.getElementById('inventory-category-filter');
    if (categorySelect) {
        const categories = Array.from(new Set(inventory.map(i => i.category).filter(Boolean))).sort();
        const previousValue = categorySelect.value || 'all';
        categorySelect.innerHTML = '<option value="all">All Categories</option>' +
            categories.map(cat => `<option value="${cat}">${cat}</option>`).join('');
        if (previousValue && previousValue !== 'all') {
            categorySelect.value = previousValue;
            if (categorySelect.value !== previousValue) {
                currentCategoryFilter = 'all';
                categorySelect.value = 'all';
            }
        }
    }

    // apply search and category filters
    let filtered = inventory;
    if (currentSearchTerm) {
        const term = currentSearchTerm.toLowerCase();
        filtered = filtered.filter(item =>
            (item.name && item.name.toLowerCase().includes(term)) ||
            (item.category && item.category.toLowerCase().includes(term))
        );
    }
    if (currentCategoryFilter && currentCategoryFilter !== 'all') {
        filtered = filtered.filter(item => item.category === currentCategoryFilter);
    }

    const tbody = document.querySelector('#inventory-table tbody');
    tbody.innerHTML='';
    filtered.forEach(item=>{
        const cartItem = cart.find(c=>c.id===item.id);
        const qtyInCart = cartItem ? cartItem.qty : 0;
        const rawLeft = item.stock - qtyInCart;
        const stockLeft = rawLeft < 0 ? 0 : rawLeft;
        const isOut = stockLeft <= 0;
        const isLow = stockLeft > 0 && stockLeft <= 5;
        const cardStatusClass = isOut ? ' inventory-card-out' : (isLow ? ' inventory-card-low' : '');
        const stockLabel = isOut ? ' (Out of stock)' : (isLow ? ' (Low stock)' : '');
        const stockClass = isOut ? 'inventory-card-stock text-danger' : (isLow ? 'inventory-card-stock text-warning' : 'inventory-card-stock');
        const buttonHtml = isOut
            ? `<button class="btn btn-secondary btn-sm" disabled>Out of stock</button>`
            : `<button class="btn btn-primary btn-sm" onclick="openAddToCartPreview(${item.id})">Add to Cart</button>`;

        const row = `<tr>
            <td>
                <div class="inventory-card${cardStatusClass}">
                    <div class="inventory-card-image">
                        <img src="${item.image||''}" alt="${item.name}">
                    </div>
                    <div class="inventory-card-body">
                        <div class="inventory-card-name">${item.name}</div>
                        <div class="inventory-card-meta">
                            <span class="inventory-card-price">₱${item.price}</span>
                            <span class="${stockClass}">Stock: ${stockLeft}${stockLabel}</span>
                            <span class="inventory-card-category">${item.category}</span>
                        </div>
                    </div>
                    <div class="inventory-card-actions">
                        ${buttonHtml}
                    </div>
                </div>
            </td>
        </tr>`;
        tbody.insertAdjacentHTML('beforeend', row);
    });
}

function handleInventorySearch(e){
    currentSearchTerm = e.target.value || '';
    loadInventory();
}

function handleInventoryCategoryChange(e){
    currentCategoryFilter = e.target.value || 'all';
    loadInventory();
}

// --- Cart ---
async function openAddToCartPreview(id){
    const inventory = await getAllInventory();
    const invItem = inventory.find(i => i.id === id);
    if (!invItem) {
        showCashierNotification('Item not found in inventory.', 'danger', 4000);
        return;
    }

    const existing = cart.find(c => c.id === id);
    const qtyInCart = existing ? existing.qty : 0;
    const stockLeft = invItem.stock - qtyInCart;
    if (stockLeft <= 0) {
        showCashierNotification('Cannot add. Item is out of stock.', 'warning', 4000);
        return;
    }

    pendingAddItem = {
        id: invItem.id,
        name: invItem.name,
        price: invItem.price,
        category: invItem.category,
        image: invItem.image || '',
        maxQty: stockLeft
    };

    const nameEl = document.getElementById('add-to-cart-name');
    const priceEl = document.getElementById('add-to-cart-price');
    const stockEl = document.getElementById('add-to-cart-stock');
    const imageEl = document.getElementById('add-to-cart-image');
    const qtyInput = document.getElementById('add-to-cart-qty');
    const statusEl = document.getElementById('add-to-cart-status');
    if (nameEl) nameEl.textContent = invItem.name || '';
    if (priceEl) priceEl.textContent = (invItem.price || 0).toFixed(2);
    if (stockEl) stockEl.textContent = stockLeft;
    if (imageEl) {
        if (invItem.image) {
            imageEl.src = invItem.image;
            imageEl.style.display = 'block';
        } else {
            imageEl.src = '';
            imageEl.style.display = 'none';
        }
    }
    if (qtyInput) {
        qtyInput.value = 1;
        qtyInput.min = 1;
        qtyInput.max = stockLeft;
    }

    if (statusEl) {
        if (stockLeft > 0 && stockLeft <= 5) {
            const msg = stockLeft === 1
                ? 'Low stock: only 1 item left.'
                : `Low stock: only ${stockLeft} items left.`;
            statusEl.textContent = msg;
            statusEl.style.display = 'block';
            statusEl.classList.remove('text-danger');
            statusEl.classList.add('text-warning');
        } else {
            statusEl.textContent = '';
            statusEl.style.display = 'none';
        }
    }

    const modalEl = document.getElementById('addToCartModal');
    if (modalEl && window.bootstrap) {
        const modal = new bootstrap.Modal(modalEl);
        modal.show();
    }
}

async function addToCart(id,name,price,category, qty = 1){
    // Re-check inventory from DB to avoid overselling
    const inventory = await getAllInventory();
    const invItem = inventory.find(i=>i.id===id);
    if(!invItem){
        showCashierNotification('Item not found in inventory.', 'danger', 4000);
        return;
    }

    const existing = cart.find(c=>c.id===id);
    const qtyInCart = existing ? existing.qty : 0;
    const stockLeft = invItem.stock - qtyInCart;
    if(stockLeft <= 0){
        showCashierNotification('Cannot add. Item is out of stock.', 'warning', 4000);
        return;
    }
    if (qty > stockLeft) {
        showCashierNotification(`Cannot add ${qty}. Only ${stockLeft} in stock.`, 'warning', 4000);
        return;
    }

    if(existing) existing.qty += qty;
    else cart.push({id,name,price,category,qty});

    loadCart();
    await loadInventory();
    const msg = qty === 1 ? 'Item added to cart.' : `Added ${qty} × ${name} to cart.`;
    showCashierNotification(msg, 'success', 2500);
}

async function handleAddToCartProceed(){
    if (!pendingAddItem) return;

    const qtyInput = document.getElementById('add-to-cart-qty');
    const raw = qtyInput ? parseInt(qtyInput.value, 10) : 0;
    const qty = isNaN(raw) ? 0 : raw;
    const statusEl = document.getElementById('add-to-cart-status');

    if (statusEl) {
        statusEl.textContent = '';
        statusEl.style.display = 'none';
        statusEl.classList.remove('text-danger');
        statusEl.classList.add('text-warning');
    }

    if (!qty || qty <= 0) {
        if (statusEl) {
            statusEl.textContent = 'Please enter a valid quantity.';
            statusEl.style.display = 'block';
        }
        showCashierNotification('Please enter a valid quantity.', 'warning', 3000);
        return;
    }
    if (qty > pendingAddItem.maxQty) {
        if (statusEl) {
            statusEl.textContent = `Cannot add ${qty}. Only ${pendingAddItem.maxQty} in stock.`;
            statusEl.style.display = 'block';
            statusEl.classList.remove('text-warning');
            statusEl.classList.add('text-danger');
        }
        showCashierNotification(`Cannot add ${qty}. Only ${pendingAddItem.maxQty} in stock.`, 'warning', 4000);
        return;
    }

    await addToCart(pendingAddItem.id, pendingAddItem.name, pendingAddItem.price, pendingAddItem.category, qty);

    const modalEl = document.getElementById('addToCartModal');
    if (modalEl && window.bootstrap) {
        const instance = bootstrap.Modal.getInstance(modalEl);
        if (instance) instance.hide();
    }

    pendingAddItem = null;
}

function loadCart(){
    const tbody = document.querySelector('#cart-table tbody');
    tbody.innerHTML='';
    cart.forEach((c,i)=>{
        const row = `<tr>
            <td>${c.name}</td>
            <td>${c.price}</td>
            <td>${c.qty}</td>
            <td>${(c.price*c.qty).toFixed(2)}</td>
            <td>${c.category}</td>
        </tr>`;
        tbody.insertAdjacentHTML('beforeend', row);
    });
    const total = cart.reduce((sum,c)=>sum+c.price*c.qty,0);
    document.getElementById('cart-total').textContent = total.toFixed(2);
}

function removeFromCart(index){
    cart.splice(index,1);
    loadCart();
    loadInventory();
}

function voidSelected(){
    // Void the entire current cart (whole transaction before checkout)
    if (cart.length === 0) {
        showCashierNotification('Cart is already empty.', 'warning', 3000);
        return;
    }
    const confirmVoid = confirm('Void current cart?');
    if (!confirmVoid) return;

    cart = [];
    loadCart();
    loadInventory();
    showCashierNotification('Cart has been voided.', 'info', 3000);
}

// --- Checkout ---
async function checkout(){
    if(cart.length===0){
        showCashierNotification('Cart is empty.', 'warning', 3000);
        return;
    }

    // Verify inventory has enough stock for each cart item
    const inventory = await getAllInventory();
    for(const c of cart){
        const invItem = inventory.find(i=>i.id===c.id);
        if(!invItem){
            showCashierNotification(`Item "${c.name}" no longer exists in inventory.`, 'danger', 4000);
            return;
        }
        if(c.qty > invItem.stock){
            showCashierNotification(`Cannot checkout. "${c.name}" has only ${invItem.stock} in stock.`, 'warning', 4000);
            return;
        }
    }

    const date = new Date().toISOString();
    const total = cart.reduce((sum,c)=>sum+c.price*c.qty,0);
    await addSale({ date, items:cart, total });

    // Apply stock deduction in DB
    for(const c of cart){
        const invItem = inventory.find(i=>i.id===c.id);
        if(invItem){
            invItem.stock -= c.qty;
            await updateInventoryStock(c.id, invItem.stock);
        }
    }

    await addAuditLog({ date, action:'Cashier checked out items'});

    // Try to send the sale to the local print server (optional, non-blocking)
    const salePayload = {
        date,
        total,
        items: cart.map(c => ({ id: c.id, name: c.name, price: c.price, qty: c.qty, category: c.category }))
    };
    sendSaleToPrintServer(salePayload).catch(err => {
        console.error('Print server error', err);
    });
    cart=[];
    loadCart();
    await loadInventory();
    await loadSalesHistory();
    showCashierNotification('Checkout completed successfully.', 'success', 3000);
}

async function sendSaleToPrintServer(sale){
    if (!PRINT_SERVER_URL) return;
    try {
        const response = await fetch(PRINT_SERVER_URL + '/print-receipt', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ sale })
        });

        if (!response.ok) {
            console.warn('Print server responded with status', response.status);
            showCashierNotification('Checkout saved, but printing failed. Please check the print server.', 'warning', 3500);
        }
    } catch (err) {
        console.error('Failed to reach print server', err);
        showCashierNotification('Checkout saved, but printer is offline or unreachable.', 'warning', 3500);
    }
}

// --- Done Shift ---
async function doneShift(){
    const confirmShift = confirm('Mark this shift as done?');
    if (!confirmShift) return;

    const date = new Date().toISOString();
    await addAuditLog({ date, action:'Cashier finished shift'});
    showCashierNotification('Shift marked as done and recorded in admin audit logs.', 'info', 3500);
}

// --- Sales History ---
async function loadSalesHistory(){
    const sales = await getAllSales();
    sales.sort((a,b)=> new Date(b.date) - new Date(a.date));
    const tbody = document.querySelector('#sales-history-table tbody');
    if (!tbody) return;
    tbody.innerHTML='';
    sales.forEach(s=>{
        if (!s.items) return;
        s.items.forEach((i, index)=>{
            const d = s.date ? new Date(s.date) : null;
            const formatted = d && !isNaN(d)
                ? d.toLocaleString(undefined, {
                    year: 'numeric', month: 'short', day: '2-digit',
                    hour: 'numeric', minute: '2-digit', hour12: true
                })
                : (s.date || '');
            const row = `
                <tr data-sale-id="${s.id}" data-item-index="${index}">
                    <td>${i.name}</td>
                    <td>${i.price}</td>
                    <td>${i.qty}</td>
                    <td>${i.category}</td>
                    <td>${formatted}</td>
                </tr>`;
            tbody.insertAdjacentHTML('beforeend', row);
        });
    });
}

function setupSalesHistorySelection(){
    const tbody = document.querySelector('#sales-history-table tbody');
    if (!tbody) return;
    tbody.addEventListener('click', (e)=>{
        const row = e.target.closest('tr');
        if (!row) return;
        Array.from(tbody.querySelectorAll('tr')).forEach(r=>r.classList.remove('table-active'));
        row.classList.add('table-active');
    });
}

// --- Expenses ---
async function addExpense(e){
    e.preventDefault();
    const description = document.getElementById('expense-desc').value;
    const cash = parseFloat(document.getElementById('expense-cash').value) || 0;
    const gcash = parseFloat(document.getElementById('expense-gcash').value) || 0;
    const date = new Date().toISOString();
    await addJournalEntry({ type:'expense', date, description, cash, gcash });
    await addAuditLog({ date, action:`Cashier added expense: ${description}` });
    e.target.reset();
    showCashierNotification('Expense added successfully.', 'success', 3000);
}
