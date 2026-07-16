// ============================================================
// UTILITÁRIOS GLOBAIS DO SISTEMA
// ============================================================

// ---- LOADING SCREEN ----------------------------------------

function showLoading() {
  const el = document.getElementById('loading-screen');
  if (el) {
    el.classList.remove('hidden');
  }
}

function hideLoading() {
  const el = document.getElementById('loading-screen');
  if (el) {
    setTimeout(() => el.classList.add('hidden'), 800);
  }
}

// ---- TOAST NOTIFICATIONS -----------------------------------

function showToast(message, type = 'info', duration = 4000) {
  let container = document.getElementById('toast-container');
  if (!container) {
    container = document.createElement('div');
    container.id = 'toast-container';
    document.body.appendChild(container);
  }

  const icons = { success: '✅', error: '❌', warning: '⚠️', info: 'ℹ️' };

  const toast = document.createElement('div');
  toast.className = `toast ${type}`;
  toast.innerHTML = `
    <span class="toast-icon">${icons[type] || icons.info}</span>
    <span>${message}</span>
  `;

  container.appendChild(toast);

  setTimeout(() => {
    toast.classList.add('toast-out');
    setTimeout(() => toast.remove(), 300);
  }, duration);
}

// ---- FORMAT HELPERS ----------------------------------------

function formatDate(ts) {
  if (!ts) return '—';
  const d = ts.toDate ? ts.toDate() : new Date(ts);
  return d.toLocaleDateString('pt-BR');
}

function formatMoney(val) {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL'
  }).format(val || 0);
}

function formatDateInput(ts) {
  if (!ts) return '';
  const d = ts.toDate ? ts.toDate() : new Date(ts);
  return d.toISOString().split('T')[0];
}

function parseDateBR(str) {
  
  if (!str) return null;
  const [d, m, y] = str.split('/');
  return new Date(`${y}-${m}-${d}`);
}

function getInitials(name) {
  if (!name) return '?';
  return name.trim().split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map(w => w[0].toUpperCase())
    .join('');
}

function diasParaVencer(dataVencimento) {
  if (!dataVencimento) return null;
  const venc = dataVencimento.toDate ? dataVencimento.toDate() : new Date(dataVencimento);
  const hoje = new Date();
  hoje.setHours(0, 0, 0, 0);
  venc.setHours(0, 0, 0, 0);
  return Math.ceil((venc - hoje) / (1000 * 60 * 60 * 24));
}

function getStatusBadge(status) {
  const map = {
    'Pago':     '<span class="badge badge-success">● Pago</span>',
    'Pendente': '<span class="badge badge-warning">● Pendente</span>',
    'Vencido':  '<span class="badge badge-danger">● Vencido</span>',
    'Ativo':    '<span class="badge badge-success">● Ativo</span>',
    'Inativo':  '<span class="badge badge-danger">● Inativo</span>',
  };
  return map[status] || `<span class="badge badge-info">${status}</span>`;
}

// ---- CONFIRMAÇÃO -------------------------------------------

function confirmar(mensagem) {
  return new Promise(resolve => {
    const overlay = document.createElement('div');
    overlay.className = 'modal-overlay active';
    overlay.innerHTML = `
      <div class="modal" style="max-width:420px">
        <div style="text-align:center;padding:8px 0">
          <div style="font-size:40px;margin-bottom:16px">⚠️</div>
          <h3 style="font-family:var(--font-display);color:var(--warning);margin-bottom:12px">Confirmação</h3>
          <p style="color:var(--text-secondary);margin-bottom:28px;font-size:15px">${mensagem}</p>
          <div style="display:flex;gap:12px;justify-content:center">
            <button class="btn btn-ghost" id="confirmar-nao">Cancelar</button>
            <button class="btn btn-danger" id="confirmar-sim">Confirmar</button>
          </div>
        </div>
      </div>
    `;
    document.body.appendChild(overlay);
    document.getElementById('confirmar-sim').onclick = () => { overlay.remove(); resolve(true); };
    document.getElementById('confirmar-nao').onclick = () => { overlay.remove(); resolve(false); };
  });
}

// ---- PLANOS ------------------------------------------------

const PLANOS = {
  mensal:     { label: 'Mensal',     dias: 30,  valor: 50.00 },
  trimestral: { label: 'Trimestral', dias: 90,  valor: 140.00 },
  anual:      { label: 'Anual',      dias: 365, valor: 550.00},
};

function calcularVencimento(plano, dataInicio) {
  const inicio = dataInicio ? new Date(dataInicio) : new Date();
  const dias = PLANOS[plano]?.dias || 30;
  const venc = new Date(inicio);
  venc.setDate(venc.getDate() + dias);
  return venc;
}

// ---- STATUS AUTOMÁTICO -------------------------------------

function calcularStatusPagamento(dataVencimento) {
  const dias = diasParaVencer(dataVencimento);
  if (dias === null) return 'Pendente';
  if (dias < 0)  return 'Vencido';
  return 'Pago';
}

// ---- SANITIZAÇÃO -------------------------------------------

function sanitize(str) {
  if (!str) return '';
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}

// ---- MODAL HELPERS -----------------------------------------

function openModal(id) {
  document.getElementById(id)?.classList.add('active');
}

function closeModal(id) {
  document.getElementById(id)?.classList.remove('active');
}

// Fecha modal ao clicar fora
document.addEventListener('click', e => {
  if (e.target.classList.contains('modal-overlay')) {
    e.target.classList.remove('active');
  }
});