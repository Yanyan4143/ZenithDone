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

let editingItemId = null;
let currentReceiptLogoData = '';
const SETTINGS_STORAGE_KEY = 'zenithPosSettings';
let editingSupplierId = null;

document.addEventListener('DOMContentLoaded', async function() {
    const session = getSession();
    if (!session || session.role !== 'admin') {
        window.location.href = 'index.html';
        return;
    }

    await loadDashboard();
    await loadInventory();
    await loadSuppliers();
    await loadSalesJournal();
    await loadExpenseJournal();
    await loadGeneralJournal();
    await loadAuditLogs();
    await loadBackupSales();

    document.getElementById('item-form').addEventListener('submit', saveItem);
    document.getElementById('item-image').addEventListener('change', function(e) {
        const file = e.target.files[0];
        if(file){
            const reader = new FileReader();
            reader.onload = () => {
                document.getElementById('image-preview').src = reader.result;
                document.getElementById('image-preview').style.display = 'block';
            };
            reader.readAsDataURL(file);
        } else {
            document.getElementById('image-preview').style.display = 'none';
        }
    });

    const supplierForm = document.getElementById('supplier-form');
    if (supplierForm) {
        supplierForm.addEventListener('submit', saveSupplier);
    }

    document.getElementById('sales-month').addEventListener('change', loadSalesJournal);

    const exportBtn = document.getElementById('export-data-btn');
    if (exportBtn) {
        exportBtn.addEventListener('click', exportAllData);
    }

    const salesJournalTable = document.getElementById('sales-journal-table');
    if (salesJournalTable) {
        salesJournalTable.addEventListener('click', handleSalesJournalRowClick);
    }

    const viewGrossBtn = document.getElementById('view-gross-btn');
    if (viewGrossBtn && window.bootstrap) {
        viewGrossBtn.addEventListener('click', () => {
            const tabTrigger = document.getElementById('sales-journal-tab');
            if (tabTrigger) {
                const tab = new bootstrap.Tab(tabTrigger);
                tab.show();
            }
            const panel = document.getElementById('sales-journal');
            if (panel) {
                panel.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }
        });
    }

    const viewLowStockBtn = document.getElementById('view-lowstock-btn');
    if (viewLowStockBtn && window.bootstrap) {
        viewLowStockBtn.addEventListener('click', () => {
            const tabTrigger = document.getElementById('inventory-tab');
            if (tabTrigger) {
                const tab = new bootstrap.Tab(tabTrigger);
                tab.show();
            }
            const panel = document.getElementById('inventory');
            if (panel) {
                panel.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }
        });
    }

    const viewOutStockBtn = document.getElementById('view-outstock-btn');
    if (viewOutStockBtn && window.bootstrap) {
        viewOutStockBtn.addEventListener('click', () => {
            const tabTrigger = document.getElementById('inventory-tab');
            if (tabTrigger) {
                const tab = new bootstrap.Tab(tabTrigger);
                tab.show();
            }
            const panel = document.getElementById('inventory');
            if (panel) {
                panel.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }
        });
    }

    const viewNetBtn = document.getElementById('view-net-btn');
    if (viewNetBtn && window.bootstrap) {
        viewNetBtn.addEventListener('click', () => {
            const tabTrigger = document.getElementById('general-journal-tab');
            if (tabTrigger) {
                const tab = new bootstrap.Tab(tabTrigger);
                tab.show();
            }
            const panel = document.getElementById('general-journal');
            if (panel) {
                panel.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }
        });
    }

    const viewExpenseBtn = document.getElementById('view-expense-btn');
    if (viewExpenseBtn && window.bootstrap) {
        viewExpenseBtn.addEventListener('click', () => {
            const tabTrigger = document.getElementById('expense-journal-tab');
            if (tabTrigger) {
                const tab = new bootstrap.Tab(tabTrigger);
                tab.show();
            }
            const panel = document.getElementById('expense-journal');
            if (panel) {
                panel.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }
        });
    }

    const adminTabsToggle = document.getElementById('adminTabsToggle');
    const adminTabs = document.getElementById('adminTabs');
    if (adminTabsToggle && adminTabs) {
        adminTabsToggle.addEventListener('click', () => {
            adminTabs.classList.toggle('admin-tabs-collapsed');
        });
    }

    const settingsForm = document.getElementById('settings-form');
    if (settingsForm) {
        settingsForm.addEventListener('submit', saveSettings);
    }
    const receiptLogoInput = document.getElementById('receipt-logo');
    if (receiptLogoInput) {
        receiptLogoInput.addEventListener('change', handleReceiptLogoChange);
    }

    const clearDataBtn = document.getElementById('clear-data-btn');
    if (clearDataBtn) {
        clearDataBtn.addEventListener('click', handleClearAllData);
    }

    const changePwdBtn = document.getElementById('change-admin-password-btn');
    if (changePwdBtn) {
        changePwdBtn.addEventListener('click', handleChangeAdminPassword);
    }

    const changeCashierPwdBtn = document.getElementById('change-cashier-password-btn');
    if (changeCashierPwdBtn) {
        changeCashierPwdBtn.addEventListener('click', handleChangeCashierPassword);
    }

    populateSettingsForm();
});

window.logout = () => {
    try {
        sessionStorage.removeItem('session');
    } catch (err) {
        console.error('Failed to clear session', err);
    }
    window.location.href = 'index.html';
};

window.showItemModal = showItemModal;
window.showSupplierModal = showSupplierModal;
window.editSupplier = editSupplier;
window.deleteSupplier = deleteSupplier;

function showItemModal(item=null){
    const modal = new bootstrap.Modal(document.getElementById('itemModal'));
    const form = document.getElementById('item-form');
    form.reset();

    if(item){
        editingItemId = item.id;
        document.getElementById('itemModalLabel').textContent = 'Edit Item';
        document.getElementById('item-name').value = item.name;
        document.getElementById('item-price').value = item.price;
        document.getElementById('item-stock').value = item.stock;
        document.getElementById('item-category').value = item.category;
        if(item.image){
            document.getElementById('image-preview').src = item.image;
            document.getElementById('image-preview').style.display = 'block';
        } else {
            document.getElementById('image-preview').style.display = 'none';
        }
    } else {
        editingItemId = null;
        document.getElementById('itemModalLabel').textContent = 'Add Item';
        document.getElementById('image-preview').style.display = 'none';
    }
    modal.show();
}

async function saveItem(e){
    e.preventDefault();
    const name = document.getElementById('item-name').value;
    const price = parseFloat(document.getElementById('item-price').value);
    const stock = parseInt(document.getElementById('item-stock').value);
    const category = document.getElementById('item-category').value;

    const imageFile = document.getElementById('item-image').files[0];
    let image = '';
    if(imageFile){
        image = await new Promise(resolve => {
            const reader = new FileReader();
            reader.onload = () => resolve(reader.result);
            reader.readAsDataURL(imageFile);
        });
    }

    if(editingItemId){
        const inventory = await getAllInventory();
        const item = inventory.find(i => i.id === editingItemId);
        item.name = name; item.price = price; item.stock = stock; item.category = category;
        if(image) item.image = image;
        await putInventoryItem(item);
        await addAuditLog({ date: new Date().toISOString(), action: `Admin edited item: ${name}` });
    } else {
        await addInventoryItem({ name, price, stock, category, image });
        await addAuditLog({ date: new Date().toISOString(), action: `Admin added item: ${name}` });
    }

    bootstrap.Modal.getInstance(document.getElementById('itemModal')).hide();
    await loadInventory();
    await loadDashboard();
}

function showSupplierModal(supplier=null){
    const modalEl = document.getElementById('supplierModal');
    if (!modalEl || !window.bootstrap) return;
    const modal = new bootstrap.Modal(modalEl);
    const form = document.getElementById('supplier-form');
    if (!form) return;
    form.reset();

    const titleEl = document.getElementById('supplierModalLabel');

    if (supplier){
        editingSupplierId = supplier.id;
        if (titleEl) titleEl.textContent = 'Edit Supplier';
        document.getElementById('supplier-name').value = supplier.name || '';
        document.getElementById('supplier-contact').value = supplier.contact || '';
        document.getElementById('supplier-phone').value = supplier.phone || '';
        document.getElementById('supplier-email').value = supplier.email || '';
        document.getElementById('supplier-address').value = supplier.address || '';
        document.getElementById('supplier-notes').value = supplier.notes || '';
    } else {
        editingSupplierId = null;
        if (titleEl) titleEl.textContent = 'Add Supplier';
    }

    modal.show();
}

async function editItem(id){
    const inventory = await getAllInventory();
    const item = inventory.find(i => i.id===id);
    if(item) showItemModal(item);
}

async function deleteItem(id){
    if(confirm('Are you sure you want to delete this item?')){
        await deleteInventoryItem(id);
        await addAuditLog({ date: new Date().toISOString(), action: `Admin deleted item with ID: ${id}` });
        await loadInventory();
        await loadDashboard();
    }
}
async function hashPassword(password){
    if (!window.crypto || !window.crypto.subtle) {
        throw new Error('Secure hashing is not supported in this browser.');
    }
    const encoder = new TextEncoder();
    const data = encoder.encode(password);
    const hashBuffer = await crypto.subtle.digest('SHA-256', data);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    const hashHex = hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
    return hashHex;
}

async function handleChangeAdminPassword(){
    const currentInput = document.getElementById('admin-current-password');
    const newInput = document.getElementById('admin-new-password');
    const confirmInput = document.getElementById('admin-confirm-password');
    const statusEl = document.getElementById('change-password-status');

    if (!currentInput || !newInput || !confirmInput || !statusEl) return;

    const current = currentInput.value || '';
    const next = newInput.value || '';
    const confirm = confirmInput.value || '';

    statusEl.classList.remove('text-success','text-danger','text-muted');
    statusEl.style.display = 'block';

    const storedHash = localStorage.getItem('user_admin_hash');
    if (!storedHash) {
        statusEl.classList.add('text-danger');
        statusEl.textContent = 'No admin password is configured. Set an admin password from the login screen first.';
        setTimeout(() => { statusEl.style.display = 'none'; }, 4000);
        return;
    }

    if (!current || !next || !confirm) {
        statusEl.classList.add('text-danger');
        statusEl.textContent = 'Please fill in all password fields.';
        setTimeout(() => { statusEl.style.display = 'none'; }, 4000);
        return;
    }

    if (next.length < 6) {
        statusEl.classList.add('text-danger');
        statusEl.textContent = 'New password must be at least 6 characters.';
        setTimeout(() => { statusEl.style.display = 'none'; }, 4000);
        return;
    }

    if (next !== confirm) {
        statusEl.classList.add('text-danger');
        statusEl.textContent = 'New password and confirmation do not match.';
        setTimeout(() => { statusEl.style.display = 'none'; }, 4000);
        return;
    }

    try {
        const currentHash = await hashPassword(current);
        if (currentHash !== storedHash) {
            statusEl.classList.add('text-danger');
            statusEl.textContent = 'Current admin password is incorrect.';
            setTimeout(() => { statusEl.style.display = 'none'; }, 4000);
            return;
        }

        const newHash = await hashPassword(next);
        localStorage.setItem('user_admin_hash', newHash);

        currentInput.value = '';
        newInput.value = '';
        confirmInput.value = '';

        statusEl.classList.add('text-success');
        statusEl.textContent = 'Admin password has been updated.';
        setTimeout(() => { statusEl.style.display = 'none'; }, 4000);
    } catch (err) {
        console.error('Failed to change admin password', err);
        statusEl.classList.add('text-danger');
        statusEl.textContent = 'Failed to change password. Please try again.';
        setTimeout(() => { statusEl.style.display = 'none'; }, 4000);
    }
}

async function handleChangeCashierPassword(){
    const newInput = document.getElementById('cashier-new-password');
    const confirmInput = document.getElementById('cashier-confirm-password');
    const statusEl = document.getElementById('change-cashier-password-status');

    if (!newInput || !confirmInput || !statusEl) return;

    const next = newInput.value || '';
    const confirm = confirmInput.value || '';

    statusEl.classList.remove('text-success','text-danger','text-muted');
    statusEl.style.display = 'block';

    if (!next || !confirm) {
        statusEl.classList.add('text-danger');
        statusEl.textContent = 'Please fill in both cashier password fields.';
        setTimeout(() => { statusEl.style.display = 'none'; }, 4000);
        return;
    }

    if (next.length < 6) {
        statusEl.classList.add('text-danger');
        statusEl.textContent = 'Cashier password must be at least 6 characters.';
        setTimeout(() => { statusEl.style.display = 'none'; }, 4000);
        return;
    }

    if (next !== confirm) {
        statusEl.classList.add('text-danger');
        statusEl.textContent = 'New cashier password and confirmation do not match.';
        setTimeout(() => { statusEl.style.display = 'none'; }, 4000);
        return;
    }

    try {
        const newHash = await hashPassword(next);
        localStorage.setItem('user_cashier_hash', newHash);

        newInput.value = '';
        confirmInput.value = '';

        statusEl.classList.add('text-success');
        statusEl.textContent = 'Cashier password has been updated.';

        try {
            await addAuditLog({ date: new Date().toISOString(), action: 'Admin changed cashier password' });
        } catch (err) {
            console.error('Failed to log cashier password change', err);
        }

        setTimeout(() => { statusEl.style.display = 'none'; }, 4000);
    } catch (err) {
        console.error('Failed to change cashier password', err);
        statusEl.classList.add('text-danger');
        statusEl.textContent = 'Failed to change cashier password. Please try again.';
        setTimeout(() => { statusEl.style.display = 'none'; }, 4000);
    }
}

async function handleClearAllData(){
    const statusEl = document.getElementById('clear-data-status');
    if (!confirm('This will delete all POS data (inventory, sales, journals, suppliers, audit logs). Continue?')) {
        return;
    }

    const storedHash = localStorage.getItem('user_admin_hash');
    if (!storedHash) {
        if (statusEl) {
            statusEl.classList.remove('text-success','text-muted');
            statusEl.classList.add('text-danger');
            statusEl.textContent = 'No admin password is configured. Please set an admin password from the login screen first.';
            statusEl.style.display = 'block';
            setTimeout(() => {
                statusEl.style.display = 'none';
            }, 4000);
        }
        return;
    }

    const password = prompt('Please enter the admin password to confirm clearing all POS data:');
    if (password === null) {
        if (statusEl) {
            statusEl.classList.remove('text-success','text-danger');
            statusEl.classList.add('text-muted');
            statusEl.textContent = 'Clear data cancelled.';
            statusEl.style.display = 'block';
            setTimeout(() => {
                statusEl.style.display = 'none';
            }, 3000);
        }
        return;
    }
    if (!password) {
        if (statusEl) {
            statusEl.classList.remove('text-success','text-muted');
            statusEl.classList.add('text-danger');
            statusEl.textContent = 'Admin password is required to clear data.';
            statusEl.style.display = 'block';
            setTimeout(() => {
                statusEl.style.display = 'none';
            }, 4000);
        }
        return;
    }

    try {
        const enteredHash = await hashPassword(password);
        if (enteredHash !== storedHash) {
            if (statusEl) {
                statusEl.classList.remove('text-success','text-muted');
                statusEl.classList.add('text-danger');
                statusEl.textContent = 'Incorrect admin password. Data was not cleared.';
                statusEl.style.display = 'block';
                setTimeout(() => {
                    statusEl.style.display = 'none';
                }, 4000);
            }
            return;
        }
    } catch (err) {
        console.error('Password verification failed', err);
        if (statusEl) {
            statusEl.classList.remove('text-success');
            statusEl.classList.add('text-danger');
            statusEl.textContent = 'Unable to verify admin password on this browser.';
            statusEl.style.display = 'block';
            setTimeout(() => {
                statusEl.style.display = 'none';
            }, 4000);
        }
        return;
    }

    if (statusEl) {
        statusEl.classList.remove('text-success','text-danger');
        statusEl.classList.add('text-muted');
        statusEl.textContent = 'Clearing data…';
        statusEl.style.display = 'block';
    }

    try {
        await clearAllData();
        await addAuditLog({ date: new Date().toISOString(), action: 'Admin cleared all POS data' });
        await loadInventory();
        await loadSuppliers();
        await loadSalesJournal();
        await loadExpenseJournal();
        await loadGeneralJournal();
        await loadAuditLogs();
        await loadBackupSales();

        if (statusEl) {
            statusEl.classList.remove('text-muted','text-danger');
            statusEl.classList.add('text-success');
            statusEl.textContent = 'All POS data has been cleared.';
        }
    } catch (err) {
        console.error('Failed to clear data', err);
        if (statusEl) {
            statusEl.classList.remove('text-muted','text-success');
            statusEl.classList.add('text-danger');
            statusEl.textContent = 'Failed to clear data. Please try again.';
        }
    }

    if (statusEl) {
        setTimeout(() => {
            statusEl.style.display = 'none';
        }, 4000);
    }
}

// --- Load Functions ---
async function loadInventory(){
    const inventory = await getAllInventory();
    const tbody = document.querySelector('#inventory-table tbody');
    tbody.innerHTML = '';
    inventory.forEach(item=>{
        const isOut = item.stock <= 0;
        const isLow = item.stock > 0 && item.stock <= 5;
        const rowClass = isOut ? 'table-danger' : (isLow ? 'table-warning' : '');
        const stockLabel = isOut ? ' (Out of stock)' : (isLow ? ' (Low stock)' : '');
        const row = `<tr class="${rowClass}">
            <td>${item.name}</td>
            <td>${item.price}</td>
            <td>${item.stock}${stockLabel}</td>
            <td>${item.category}</td>
            <td class="text-end">
                <button class="btn btn-sm btn-primary me-1" onclick="editItem(${item.id})">Edit</button>
                <button class="btn btn-sm btn-danger" onclick="deleteItem(${item.id})">Delete</button>
            </td>
        </tr>`;
        tbody.insertAdjacentHTML('beforeend', row);
    });
}

async function saveSupplier(e){
    e.preventDefault();
    const name = document.getElementById('supplier-name').value.trim();
    const contact = document.getElementById('supplier-contact').value.trim();
    const phone = document.getElementById('supplier-phone').value.trim();
    const email = document.getElementById('supplier-email').value.trim();
    const address = document.getElementById('supplier-address').value.trim();
    const notes = document.getElementById('supplier-notes').value.trim();

    if (!name) {
        alert('Supplier name is required.');
        return;
    }

    const supplier = {
        name,
        contact,
        phone,
        email,
        address,
        notes
    };

    const now = new Date().toISOString();

    if (editingSupplierId != null) {
        supplier.id = editingSupplierId;
        await updateSupplierRecord(supplier);
        await addAuditLog({ date: now, action: `Admin edited supplier: ${name}` });
    } else {
        await addSupplierRecord(supplier);
        await addAuditLog({ date: now, action: `Admin added supplier: ${name}` });
    }

    const modalEl = document.getElementById('supplierModal');
    if (modalEl && window.bootstrap) {
        const instance = bootstrap.Modal.getInstance(modalEl);
        if (instance) instance.hide();
    }

    editingSupplierId = null;
    await loadSuppliers();
}

async function editSupplier(id){
    const suppliers = await getAllSuppliers();
    const supplier = suppliers.find(s => s.id === id);
    if (supplier) {
        showSupplierModal(supplier);
    }
}

async function deleteSupplier(id){
    if (!confirm('Are you sure you want to delete this supplier?')) return;
    const suppliers = await getAllSuppliers();
    const supplier = suppliers.find(s => s.id === id);
    const name = supplier && supplier.name ? supplier.name : `ID ${id}`;
    await deleteSupplierRecord(id);
    await addAuditLog({ date: new Date().toISOString(), action: `Admin deleted supplier: ${name}` });
    await loadSuppliers();
}

async function loadSuppliers(){
    const suppliers = await getAllSuppliers();
    const tbody = document.querySelector('#suppliers-table tbody');
    if (!tbody) return;
    tbody.innerHTML = '';
    suppliers.forEach(s => {
        const row = `<tr>
            <td>${s.name || ''}</td>
            <td>${s.contact || ''}</td>
            <td>${s.phone || ''}</td>
            <td>${s.email || ''}</td>
            <td>${s.address || ''}</td>
            <td class="text-end">
                <button class="btn btn-sm btn-primary me-1" onclick="editSupplier(${s.id})">Edit</button>
                <button class="btn btn-sm btn-danger" onclick="deleteSupplier(${s.id})">Delete</button>
            </td>
        </tr>`;
        tbody.insertAdjacentHTML('beforeend', row);
    });
}

async function loadDashboard(){
    const inventory = await getAllInventory();
    const sales = await getAllSales();
    const journals = await getAllJournals();
    const expenses = journals.filter(j=>j.type==='expense');

    document.getElementById('total-items').textContent = inventory.length;
    const totalGross = sales.reduce((sum,s)=>sum+s.total,0);
    const totalExpense = expenses.reduce((sum,e)=>sum+e.cash+e.gcash,0);

    const lowStockCount = inventory.filter(i=>i.stock>0 && i.stock<=5).length;
    const outStockCount = inventory.filter(i=>i.stock<=0).length;

    document.getElementById('total-gross').textContent = totalGross.toFixed(2);
    document.getElementById('total-net').textContent = (totalGross-totalExpense).toFixed(2);
    const totalExpenseEl = document.getElementById('total-expense');
    if(totalExpenseEl) totalExpenseEl.textContent = totalExpense.toFixed(2);
    const lowStockEl = document.getElementById('low-stock-count');
    if(lowStockEl) lowStockEl.textContent = lowStockCount;
    const outStockEl = document.getElementById('out-stock-count');
    if(outStockEl) outStockEl.textContent = outStockCount;

    // ----- Revenue vs Expense (This Year) -----
    const currentYear = new Date().getFullYear();
    const months = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
    const monthlyRevenue = new Array(12).fill(0);
    const monthlyExpense = new Array(12).fill(0);

    sales.forEach(s=>{
        const [year,month] = s.date.split('T')[0].split('-');
        if(parseInt(year,10) === currentYear){
            const mIndex = parseInt(month,10) - 1;
            if(mIndex>=0 && mIndex<12){
                monthlyRevenue[mIndex] += s.total;
            }
        }
    });

    expenses.forEach(e=>{
        const [year,month] = e.date.split('T')[0].split('-');
        if(parseInt(year,10) === currentYear){
            const mIndex = parseInt(month,10) - 1;
            if(mIndex>=0 && mIndex<12){
                monthlyExpense[mIndex] += (e.cash + e.gcash);
            }
        }
    });

    const ytdRevenue = monthlyRevenue.reduce((a,b)=>a+b,0);
    const ytdExpense = monthlyExpense.reduce((a,b)=>a+b,0);
    const ytdProfit = ytdRevenue - ytdExpense;
    const margin = ytdRevenue > 0 ? (ytdProfit / ytdRevenue) * 100 : 0;

    const revEl = document.getElementById('ytd-revenue');
    if(revEl) revEl.textContent = ytdRevenue.toFixed(2);
    const expEl = document.getElementById('ytd-expense');
    if(expEl) expEl.textContent = ytdExpense.toFixed(2);
    const profEl = document.getElementById('ytd-profit');
    if(profEl) profEl.textContent = ytdProfit.toFixed(2);
    const marginEl = document.getElementById('ytd-margin');
    if(marginEl) marginEl.textContent = `${margin.toFixed(1)}%`;

    const chartCanvas = document.getElementById('revenue-expense-chart');
    if(chartCanvas && window.Chart){
        if(window.revenueExpenseChart){
            window.revenueExpenseChart.destroy();
        }
        window.revenueExpenseChart = new Chart(chartCanvas, {
            type: 'bar',
            data: {
                labels: months,
                datasets: [
                    {
                        label: 'Revenue',
                        data: monthlyRevenue,
                        backgroundColor: 'rgba(59, 130, 246, 0.7)',
                        borderRadius: 4,
                    },
                    {
                        label: 'Expenses',
                        data: monthlyExpense,
                        backgroundColor: 'rgba(239, 68, 68, 0.7)',
                        borderRadius: 4,
                    }
                ]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: {
                        display: true,
                        labels: {
                            font: { size: 10 }
                        }
                    }
                },
                scales: {
                    x: {
                        ticks: { font: { size: 10 } }
                    },
                    y: {
                        ticks: {
                            font: { size: 10 },
                            callback: value => `₱${value}`
                        }
                    }
                }
            }
        });
    }

    // ----- Top Selling Items (all-time) -----
    const topSellingMap = {};
    sales.forEach(s=>{
        s.items.forEach(i=>{
            const key = i.id || `${i.name}-${i.category}`;
            if(!topSellingMap[key]){
                topSellingMap[key] = { id: i.id, name: i.name, category: i.category, qty: 0, gross: 0 };
            }
            topSellingMap[key].qty += i.qty;
            topSellingMap[key].gross += i.price * i.qty;
        });
    });

    const topSelling = Object.values(topSellingMap)
        .sort((a,b)=>b.qty - a.qty)
        .slice(0, 10);

    const topTableBody = document.querySelector('#top-selling-table tbody');
    if(topTableBody){
        topTableBody.innerHTML = '';
        topSelling.forEach(item=>{
            const row = `<tr>
                <td>${item.name}</td>
                <td>${item.qty}</td>
                <td>${item.gross.toFixed(2)}</td>
                <td>${item.category}</td>
            </tr>`;
            topTableBody.insertAdjacentHTML('beforeend', row);
        });
    }
}

async function loadSalesJournal(){
    const month = document.getElementById('sales-month').value;
    const sales = await getAllSales();
    const tbody = document.querySelector('#sales-journal-table tbody');
    tbody.innerHTML = '';
    const currentYear = new Date().getFullYear();
    const monthlySales = {};
    sales.forEach(s=>{
        const date = s.date.split('T')[0];
        if(date.startsWith(`${currentYear}-${month}`)){
            if(!monthlySales[date]) monthlySales[date] = { table:0, food:0, drinks:0, gross:0 };
            s.items.forEach(i=>{
                monthlySales[date].gross += i.price*i.qty;
                if(i.category==='table') monthlySales[date].table+=i.price*i.qty;
                else if(i.category==='food') monthlySales[date].food+=i.price*i.qty;
                else if(i.category==='drinks') monthlySales[date].drinks+=i.price*i.qty;
            });
        }
    });
    const sortedDates = Object.keys(monthlySales).sort((a,b)=> new Date(b) - new Date(a));
    sortedDates.forEach(date=>{
        const row = `<tr class="sales-journal-row" data-date="${date}">
            <td>${date}</td>
            <td>${monthlySales[date].table.toFixed(2)}</td>
            <td>${(monthlySales[date].food+monthlySales[date].drinks).toFixed(2)}</td>
            <td>${monthlySales[date].gross.toFixed(2)}</td>
            <td><button type="button" class="btn btn-outline-primary btn-sm">View</button></td>
        </tr>`;
        tbody.insertAdjacentHTML('beforeend', row);
    });
    const totalMonthly = Object.values(monthlySales).reduce((sum,d)=>sum+d.gross,0);
    document.getElementById('monthly-gross').textContent = totalMonthly.toFixed(2);
}

async function handleSalesJournalRowClick(event){
    const row = event.target.closest('tr');
    if (!row || !row.dataset || !row.dataset.date) return;
    const date = row.dataset.date;
    await showSalesDetailsForDate(date);
}

async function showSalesDetailsForDate(date){
    const sales = await getAllSales();
    const items = [];
    let total = 0;

    sales.forEach(s => {
        if (!s.date || !s.items) return;
        const saleDate = s.date.split('T')[0];
        if (saleDate !== date) return;
        s.items.forEach(i => {
            const lineTotal = (i.price || 0) * (i.qty || 0);
            total += lineTotal;
            items.push({
                name: i.name,
                category: i.category,
                price: i.price,
                qty: i.qty,
                lineTotal
            });
        });
    });

    const tbody = document.querySelector('#sales-details-table tbody');
    if (!tbody) return;
    tbody.innerHTML = '';

    items.forEach(item => {
        const row = `<tr>
            <td>${item.name}</td>
            <td>${item.category || ''}</td>
            <td>${(item.price || 0).toFixed(2)}</td>
            <td>${item.qty}</td>
            <td>${item.lineTotal.toFixed(2)}</td>
        </tr>`;
        tbody.insertAdjacentHTML('beforeend', row);
    });

    const totalEl = document.getElementById('sales-details-total');
    if (totalEl) {
        totalEl.textContent = total.toFixed(2);
    }

    const titleEl = document.getElementById('salesDetailsModalLabel');
    if (titleEl) {
        titleEl.textContent = `Sales Details - ${date}`;
    }

    const modalEl = document.getElementById('salesDetailsModal');
    if (modalEl && window.bootstrap) {
        const modal = new bootstrap.Modal(modalEl);
        modal.show();
    }
}

async function loadExpenseJournal(){
    const journals = await getAllJournals();
    const expenses = journals
        .filter(j=>j.type==='expense')
        .sort((a,b)=> new Date(b.date) - new Date(a.date));
    const tbody = document.querySelector('#expense-journal-table tbody');
    tbody.innerHTML = '';
    expenses.forEach(e=>{
        const d = e.date ? new Date(e.date) : null;
        const formatted = d && !isNaN(d)
            ? d.toLocaleString(undefined, {
                year: 'numeric', month: 'long', day: '2-digit',
                hour: 'numeric', minute: '2-digit', hour12: true
            })
            : (e.date || '');
        const row = `<tr>
            <td>${formatted}</td>
            <td>${e.description}</td>
            <td>${e.cash}</td>
            <td>${e.gcash}</td>
        </tr>`;
        tbody.insertAdjacentHTML('beforeend', row);
    });
    const totalExpenses = expenses.reduce((sum,e)=>sum+e.cash+e.gcash,0);
    document.getElementById('monthly-expenses').textContent = totalExpenses.toFixed(2);
}

async function loadGeneralJournal(){
    const sales = await getAllSales();
    const journals = await getAllJournals();
    const expenses = journals.filter(j=>j.type==='expense');
    const currentYear = new Date().getFullYear();
    const yearly = {};
    sales.forEach(s=>{
        const dateParts = s.date.split('-');
        if(dateParts[0]==currentYear){
            const month = dateParts[1];
            if(!yearly[month]) yearly[month]={gross:0, expenses:0};
            yearly[month].gross += s.total;
        }
    });
    expenses.forEach(e=>{
        const dateParts = e.date.split('-');
        if(dateParts[0]==currentYear){
            const month = dateParts[1];
            if(yearly[month]) yearly[month].expenses+=e.cash+e.gcash;
        }
    });
    const tbody = document.querySelector('#general-journal-table tbody');
    tbody.innerHTML='';
    const months = Object.keys(yearly).sort((a,b)=> b.localeCompare(a));
    months.forEach(month=>{
        const net = yearly[month].gross-yearly[month].expenses;
        const row = `<tr>
            <td>${month}</td>
            <td>${yearly[month].gross.toFixed(2)}</td>
            <td>${yearly[month].expenses.toFixed(2)}</td>
            <td>${net.toFixed(2)}</td>
        </tr>`;
        tbody.insertAdjacentHTML('beforeend', row);
    });
    const annualNet = Object.values(yearly).reduce((sum,m)=>sum+(m.gross-m.expenses),0);
    document.getElementById('annual-net').textContent = annualNet.toFixed(2);
}

async function loadAuditLogs(){
    const logs = await getAllAuditLogs();
    // sort by date descending so newest logs appear first
    logs.sort((a, b) => new Date(b.date) - new Date(a.date));
    const tbody = document.querySelector('#audit-logs-table tbody');
    tbody.innerHTML='';
    logs.forEach(log=>{
        const d = log.date ? new Date(log.date) : null;
        const formatted = d && !isNaN(d)
            ? d.toLocaleString(undefined, {
                year: 'numeric', month: 'long', day: '2-digit',
                hour: 'numeric', minute: '2-digit', hour12: true
            })
            : (log.date || '');
        const row = `<tr>
            <td>${formatted}</td>
            <td>${log.action}</td>
        </tr>`;
        tbody.insertAdjacentHTML('beforeend', row);
    });
}

async function loadBackupSales(){
    const sales = await getAllSales();
    const tbody = document.querySelector('#backup-sales-table tbody');
    tbody.innerHTML='';
    const sortedSales = [...sales].sort((a,b)=> new Date(b.date) - new Date(a.date));
        sortedSales.forEach(s=>{
            s.items.forEach(i=>{
                const row = `<tr>
                    <td>${i.name}</td>
                    <td>${i.price}</td>
                    <td>${i.qty}</td>
                    <td>${i.category}</td>
                    <td>${s.date}</td>
                </tr>`;
                tbody.insertAdjacentHTML('beforeend', row);
            });
        });
}

function populateSettingsForm(){
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return;
    let data;
    try {
        data = JSON.parse(raw);
    } catch {
        return;
    }

    const vatInput = document.getElementById('vat-rate');
    const scInput = document.getElementById('service-charge-rate');
    const titleInput = document.getElementById('receipt-title');
    const footerInput = document.getElementById('receipt-footer');
    const logoPreview = document.getElementById('receipt-logo-preview');

    if (vatInput && data.vatRate != null) vatInput.value = data.vatRate;
    if (scInput && data.serviceChargeRate != null) scInput.value = data.serviceChargeRate;
    if (titleInput && data.receiptTitle != null) titleInput.value = data.receiptTitle;
    if (footerInput && data.receiptFooter != null) footerInput.value = data.receiptFooter;

    currentReceiptLogoData = data.receiptLogo || '';
    if (logoPreview) {
        if (currentReceiptLogoData) {
            logoPreview.src = currentReceiptLogoData;
            logoPreview.style.display = 'block';
        } else {
            logoPreview.src = '';
            logoPreview.style.display = 'none';
        }
    }
}

function handleReceiptLogoChange(e){
    const file = e.target.files && e.target.files[0];
    const preview = document.getElementById('receipt-logo-preview');
    if (!file) {
        currentReceiptLogoData = '';
        if (preview) {
            preview.src = '';
            preview.style.display = 'none';
        }
        return;
    }
    const reader = new FileReader();
    reader.onload = () => {
        currentReceiptLogoData = reader.result;
        if (preview) {
            preview.src = currentReceiptLogoData;
            preview.style.display = 'block';
        }
    };
    reader.readAsDataURL(file);
}

function saveSettings(e){
    e.preventDefault();
    const vatInput = document.getElementById('vat-rate');
    const scInput = document.getElementById('service-charge-rate');
    const titleInput = document.getElementById('receipt-title');
    const footerInput = document.getElementById('receipt-footer');
    const statusEl = document.getElementById('settings-status');

    const vat = vatInput ? parseFloat(vatInput.value) || 0 : 0;
    const sc = scInput ? parseFloat(scInput.value) || 0 : 0;
    const title = titleInput ? titleInput.value || '' : '';
    const footer = footerInput ? footerInput.value || '' : '';

    const data = {
        vatRate: vat,
        serviceChargeRate: sc,
        receiptTitle: title,
        receiptFooter: footer,
        receiptLogo: currentReceiptLogoData || ''
    };

    localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(data));

    if (statusEl) {
        statusEl.textContent = 'Settings saved.';
        statusEl.style.display = 'block';
        setTimeout(() => {
            statusEl.style.display = 'none';
        }, 2500);
    }
}

// Utility: auto-fit columns in a SheetJS worksheet based on data
function autofitSheet(worksheet, rows){
    if (!worksheet || !rows || !rows.length) return;
    const headers = Object.keys(rows[0]);
    const colWidths = headers.map(header => {
        const headerLength = String(header).length;
        const maxCellLength = rows.reduce((max, row) => {
            const value = row[header] == null ? '' : String(row[header]);
            return Math.max(max, value.length);
        }, 0);
        return { wch: Math.max(headerLength, maxCellLength) + 2 };
    });
    worksheet['!cols'] = colWidths;
}

// --- Export all data to Excel ---
async function exportAllData(){
    const btn = document.getElementById('export-data-btn');
    if (btn) {
        btn.disabled = true;
        btn.textContent = 'Exporting…';
    }

    try {
        const [inventory, sales, journals, auditLogs] = await Promise.all([
            getAllInventory(),
            getAllSales(),
            getAllJournals(),
            getAllAuditLogs()
        ]);

        const wb = XLSX.utils.book_new();

        const totalGross = sales.reduce((sum, s) => sum + (s.total || 0), 0);
        const expensesOnly = journals.filter(j => j.type === 'expense');
        const totalExpenses = expensesOnly.reduce((sum, e) => sum + (e.cash || 0) + (e.gcash || 0), 0);

        const summaryRows = [
            { Metric: 'Export Date', Value: new Date().toLocaleString() },
            { Metric: 'Inventory Items', Value: inventory.length },
            { Metric: 'Total Gross Sales', Value: totalGross.toFixed(2) },
            { Metric: 'Total Expenses', Value: totalExpenses.toFixed(2) },
            { Metric: 'Net Sales', Value: (totalGross - totalExpenses).toFixed(2) }
        ];
        const wsSummary = XLSX.utils.json_to_sheet(summaryRows);
        autofitSheet(wsSummary, summaryRows);
        XLSX.utils.book_append_sheet(wb, wsSummary, 'Summary');

        const inventoryData = inventory.map(item => ({
            ID: item.id,
            Name: item.name,
            Price: item.price,
            Stock: item.stock,
            Category: item.category
        }));
        const wsInventory = XLSX.utils.json_to_sheet(inventoryData);
        autofitSheet(wsInventory, inventoryData);
        XLSX.utils.book_append_sheet(wb, wsInventory, 'Inventory');

        const salesRows = [];
        sales.forEach(s => {
            if (!s.items) return;
            s.items.forEach(i => {
                salesRows.push({
                    SaleID: s.id,
                    Date: s.date,
                    ItemID: i.id,
                    Name: i.name,
                    Category: i.category,
                    Price: i.price,
                    Qty: i.qty,
                    LineTotal: (i.price || 0) * (i.qty || 0),
                    SaleTotal: s.total
                });
            });
        });
        salesRows.sort((a, b) => new Date(b.Date) - new Date(a.Date));
        const wsSales = XLSX.utils.json_to_sheet(salesRows);
        autofitSheet(wsSales, salesRows);
        XLSX.utils.book_append_sheet(wb, wsSales, 'Sales');

        const journalRows = journals.map(j => ({
            ID: j.id,
            Type: j.type,
            Date: j.date,
            Description: j.description || '',
            Cash: j.cash || 0,
            GCash: j.gcash || 0
        }));
        journalRows.sort((a, b) => new Date(b.Date) - new Date(a.Date));
        const wsJournals = XLSX.utils.json_to_sheet(journalRows);
        autofitSheet(wsJournals, journalRows);
        XLSX.utils.book_append_sheet(wb, wsJournals, 'Journals');

        const auditRows = auditLogs.map(log => ({
            ID: log.id,
            Date: log.date,
            Action: log.action
        }));
        auditRows.sort((a, b) => new Date(b.Date) - new Date(a.Date));
        const wsAudit = XLSX.utils.json_to_sheet(auditRows);
        autofitSheet(wsAudit, auditRows);
        XLSX.utils.book_append_sheet(wb, wsAudit, 'Audit Logs');

        const backupRows = [];
        sales.forEach(s => {
            if (!s.items) return;
            s.items.forEach(i => {
                backupRows.push({
                    Name: i.name,
                    Price: i.price,
                    Quantity: i.qty,
                    Category: i.category,
                    Date: s.date
                });
            });
        });
        backupRows.sort((a, b) => new Date(b.Date) - new Date(a.Date));
        const wsBackup = XLSX.utils.json_to_sheet(backupRows);
        autofitSheet(wsBackup, backupRows);
        XLSX.utils.book_append_sheet(wb, wsBackup, 'Backup Sales');

        const fileName = `Zenith_POS_Export_${new Date().toISOString().split('T')[0]}.xlsx`;
        XLSX.writeFile(wb, fileName);
    } catch (err) {
        console.error('Export failed', err);
        alert('Failed to export data. Please try again.');
    } finally {
        if (btn) {
            btn.disabled = false;
            btn.textContent = 'Export Data';
        }
    }
}
