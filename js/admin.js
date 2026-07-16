// ============================================================
// ADMIN.JS — Lógica completa do painel administrativo
// ============================================================

// ---- Estado Global ----------------------------------------
let todosAlunos    = [];
let todosPagamentos = [];
let chartPlanos, chartStatus, chartCrescimento, chartFaturamento;
let chartInadimplencia, chartReceita;
let paginaAtual = 'dashboard';
let compPgtoIdAtual = null;
let compAlunoIdAtual = null;

// ============================================================
// AUTENTICAÇÃO
// ============================================================

auth.onAuthStateChanged(user => {
  if (!user) {
    window.location.href = 'login-admin.html';
    return;
  }
  // Exibir dados do admin
  const email = user.email || 'Admin';
  document.getElementById('admin-email').textContent = email;
  document.getElementById('admin-avatar').textContent = email[0].toUpperCase();
  document.getElementById('dash-date').textContent = new Date().toLocaleDateString('pt-BR', {
    weekday: 'long', year: 'numeric', month: 'long', day: 'numeric'
  });

  inicializarSistema();
});

async function logout() {
  const ok = await confirmar('Deseja realmente sair do painel?');
  if (ok) {
    await auth.signOut();
    window.location.href = 'login-admin.html';
  }
}

// ============================================================
// NAVEGAÇÃO
// ============================================================

function navigate(pagina, btn) {
  paginaAtual = pagina;

  // Atualizar nav
  document.querySelectorAll('.nav-item').forEach(i => i.classList.remove('active'));
  if (btn) btn.classList.add('active');

  // Mostrar seção
  document.querySelectorAll('.page-section').forEach(s => s.classList.remove('active'));
  document.getElementById('page-' + pagina)?.classList.add('active');

  // Fechar sidebar mobile
  document.getElementById('sidebar').classList.remove('open');

  // Carregar dados se necessário
  if (pagina === 'alunos')       renderTabela(todosAlunos);
  if (pagina === 'pagamentos')   renderPagamentos(todosPagamentos);
  if (pagina === 'financeiro')   renderFinanceiro();
  if (pagina === 'notificacoes') carregarNotificacoes();
}

// Mobile sidebar
document.getElementById('menu-toggle').addEventListener('click', () => {
  document.getElementById('sidebar').classList.toggle('open');
});

// ============================================================
// INICIALIZAÇÃO
// ============================================================

async function inicializarSistema() {
  showLoading();
  try {
    await carregarAlunos();
    await atualizarStatusVencidos();
    await atualizarDashboard();
    carregarNotificacoesCount();
  } catch (err) {
    console.error(err);
    showToast('Erro ao carregar dados: ' + err.message, 'error');
  }
  hideLoading();
}

// ============================================================
// ALUNOS — CRUD
// ============================================================

async function carregarAlunos() {
  const snap = await db.collection(COLECOES.ALUNOS)
    .orderBy('criadoEm', 'desc')
    .get();

  todosAlunos = snap.docs.map(d => ({ id: d.id, ...d.data() }));

  // Carregar pagamentos
  const pSnap = await db.collection(COLECOES.PAGAMENTOS)
    .orderBy('criadoEm', 'desc')
    .get();
  todosPagamentos = pSnap.docs.map(d => ({ id: d.id, ...d.data() }));

  return todosAlunos;
}

function renderTabela(alunos) {
  const tbody = document.getElementById('tabela-alunos');
  document.getElementById('total-filtrados').textContent = `${alunos.length} aluno(s)`;

  if (!alunos.length) {
    tbody.innerHTML = `<tr><td colspan="7"><div class="empty-state"><div class="empty-state-icon">👤</div><div class="empty-state-text">Nenhum aluno encontrado</div></div></td></tr>`;
    return;
  }

  tbody.innerHTML = alunos.map(a => {
    const dias = diasParaVencer(a.vencimento);
    const vencStr = a.vencimento ? formatDate(a.vencimento) : '—';
    const aviso = dias !== null && dias >= 0 && dias <= 5
      ? `<span title="${dias} dias para vencer" style="color:var(--warning)"> ⚠️</span>` : '';

    return `<tr>
      <td>
        <div class="student-name-cell">
          <div class="avatar" style="width:34px;height:34px;font-size:13px">${getInitials(a.nome)}</div>
          <div>
            <div class="name">${sanitize(a.nome)}</div>
            <div class="phone">${sanitize(a.telefone || '—')}</div>
          </div>
        </div>
      </td>
      <td>${sanitize(a.nascimento || '—')}</td>
      <td><span class="badge badge-info">${PLANOS[a.plano]?.label || a.plano || '—'}</span></td>
      <td>${vencStr}${aviso}</td>
      <td>${formatMoney(a.valor)}</td>
      <td>${getStatusBadge(a.status || 'Ativo')}</td>
      <td>
        <div style="display:flex;gap:6px">
          <button class="btn btn-ghost btn-sm" onclick="editarAluno('${a.id}')" title="Editar">✏️</button>
          <button class="btn btn-ghost btn-sm" onclick="verHistorico('${a.id}')" title="Histórico">📋</button>
          <button class="btn btn-danger btn-sm" onclick="excluirAluno('${a.id}')" title="Excluir">🗑️</button>
        </div>
      </td>
    </tr>`;
  }).join('');
}

function renderPagamentos(pagamentos) {
  const tbody = document.getElementById('tabela-pagamentos');

  if (!pagamentos.length) {
    tbody.innerHTML = `<tr><td colspan="7"><div class="empty-state"><div class="empty-state-icon">💳</div><div class="empty-state-text">Nenhum pagamento encontrado</div></div></td></tr>`;
    return;
  }

  tbody.innerHTML = pagamentos.map(p => {
    const aluno = todosAlunos.find(a => a.id === p.alunoId) || {};
    const temComp = !!p.comprovanteUrl;

    return `<tr>
      <td>
        <div class="student-name-cell">
          <div class="avatar" style="width:32px;height:32px;font-size:12px">${getInitials(aluno.nome || '?')}</div>
          <div class="name">${sanitize(aluno.nome || p.alunoNome || '—')}</div>
        </div>
      </td>
      <td><span class="badge badge-info">${PLANOS[p.plano]?.label || p.plano || '—'}</span></td>
      <td style="color:var(--success);font-weight:600">${formatMoney(p.valor)}</td>
      <td>${formatDate(p.vencimento)}</td>
      <td>${getStatusBadge(p.status || 'Pendente')}</td>
      <td>
        ${temComp
          ? `<button class="btn btn-ghost btn-sm" onclick="verComprovante('${p.id}','${p.alunoId}')">👁 Ver</button>`
          : `<button class="btn btn-ghost btn-sm" onclick="abrirUploadComp('${p.id}','${p.alunoId}')">📤 Enviar</button>`
        }
      </td>
      <td>
        <div style="display:flex;gap:6px">
          <button class="btn btn-success btn-sm" onclick="aprovarPgto('${p.id}')" title="Marcar como Pago">✅</button>
          <button class="btn btn-danger btn-sm" onclick="rejeitarPgto('${p.id}')" title="Marcar como Vencido">❌</button>
        </div>
      </td>
    </tr>`;
  }).join('');
}

// ---- Novo/Editar Aluno ------------------------------------

document.getElementById('aluno-plano').addEventListener('change', atualizarValorPlano);
document.getElementById('aluno-inicio').addEventListener('change', atualizarValorPlano);

function atualizarValorPlano() {
  const plano  = document.getElementById('aluno-plano').value;
  const inicio = document.getElementById('aluno-inicio').value;

  if (plano && PLANOS[plano]) {
    document.getElementById('aluno-valor').value = PLANOS[plano].valor.toFixed(2);
    if (inicio) {
      const venc = calcularVencimento(plano, inicio);
      document.getElementById('aluno-vencimento').value = venc.toISOString().split('T')[0];
    }
  }
}

// Máscara data de nascimento no modal
document.getElementById('aluno-nasc').addEventListener('input', function() {
  let v = this.value.replace(/\D/g, '');
  if (v.length >= 3) v = v.slice(0,2) + '/' + v.slice(2);
  if (v.length >= 6) v = v.slice(0,5) + '/' + v.slice(5,9);
  this.value = v;
});

document.getElementById('form-aluno').addEventListener('submit', async function(e) {
  e.preventDefault();
  const btn = document.getElementById('btn-salvar-aluno');
  btn.disabled = true;
  btn.textContent = '⏳ Salvando...';

  try {
    const id      = document.getElementById('aluno-id').value;
    const nome    = document.getElementById('aluno-nome').value.trim();
    const nasc    = document.getElementById('aluno-nasc').value.trim();
    const tel     = document.getElementById('aluno-tel').value.trim();
    const plano   = document.getElementById('aluno-plano').value;
    const inicio  = document.getElementById('aluno-inicio').value;
    const venc    = document.getElementById('aluno-vencimento').value;
    const valor   = parseFloat(document.getElementById('aluno-valor').value) || 0;
    const obs     = document.getElementById('aluno-obs').value.trim();

    if (!nome || !nasc || !plano) {
      showToast('Preencha os campos obrigatórios.', 'warning');
      return;
    }

    const dados = {
      nome,
      nomeNorm: nome.toLowerCase(),
      nascimento: nasc,
      telefone: tel,
    
      plano,
      inicio,
      vencimento: venc ? firebase.firestore.Timestamp.fromDate(new Date(venc + 'T00:00:00')) : null,
      valor,
      observacoes: obs,
      status: 'Ativo',
      atualizadoEm: firebase.firestore.FieldValue.serverTimestamp(),
    };

    if (id) {
      // Editar
      await db.collection(COLECOES.ALUNOS).doc(id).update(dados);

      // Registrar histórico
      await registrarHistorico(id, nome, 'Edição', 'Dados do aluno atualizados');
      showToast('Aluno atualizado com sucesso!', 'success');
    } else {
      // Criar
      dados.criadoEm = firebase.firestore.FieldValue.serverTimestamp();
      const docRef = await db.collection(COLECOES.ALUNOS).add(dados);

      // Criar pagamento inicial
      await db.collection(COLECOES.PAGAMENTOS).add({
        alunoId: docRef.id,
        alunoNome: nome,
        plano,
        valor,
        vencimento: dados.vencimento,
        status: 'Pendente',
        comprovanteUrl: null,
        criadoEm: firebase.firestore.FieldValue.serverTimestamp(),
      });

      // Notificação
      await criarNotificacao('🆕 Novo aluno cadastrado', `${nome} foi adicionado ao sistema.`, 'info');
      await registrarHistorico(docRef.id, nome, 'Cadastro', 'Aluno cadastrado no sistema');
      showToast('Aluno cadastrado com sucesso!', 'success');
    }

    closeModal('modal-aluno');
    limparFormAluno();
    await carregarAlunos();
    await atualizarDashboard();

  } catch (err) {
    console.error(err);
    showToast('Erro: ' + err.message, 'error');
  } finally {
    btn.disabled = false;
    btn.textContent = '💾 Salvar';
  }
});

function limparFormAluno() {
  document.getElementById('aluno-id').value = '';
  document.getElementById('form-aluno').reset();
  document.getElementById('modal-aluno-titulo').textContent = 'Novo Aluno';
}

document.querySelector('[onclick="openModal(\'modal-aluno\')"]');
document.querySelectorAll('[onclick*="openModal(\'modal-aluno\'"]').forEach(el => {
  el.addEventListener('click', limparFormAluno);
});

function editarAluno(id) {
  const a = todosAlunos.find(x => x.id === id);
  if (!a) return;

  document.getElementById('aluno-id').value = id;
  document.getElementById('aluno-nome').value = a.nome || '';
  document.getElementById('aluno-nasc').value = a.nascimento || '';
  document.getElementById('aluno-tel').value  = a.telefone || '';
  document.getElementById('aluno-email').value = a.email || '';
  document.getElementById('aluno-plano').value = a.plano || '';
  document.getElementById('aluno-inicio').value = a.inicio || '';
  document.getElementById('aluno-valor').value = a.valor || '';
  document.getElementById('aluno-obs').value   = a.observacoes || '';

  if (a.vencimento) {
    const d = a.vencimento.toDate ? a.vencimento.toDate() : new Date(a.vencimento);
    document.getElementById('aluno-vencimento').value = d.toISOString().split('T')[0];
  }

  document.getElementById('modal-aluno-titulo').textContent = 'Editar Aluno';
  openModal('modal-aluno');
}

async function excluirAluno(id) {
  const a = todosAlunos.find(x => x.id === id);
  const ok = await confirmar(`Deseja excluir o aluno "${a?.nome}"? Esta ação não pode ser desfeita.`);
  if (!ok) return;

  try {
    await db.collection(COLECOES.ALUNOS).doc(id).delete();

    // Excluir pagamentos associados
    const pgtos = await db.collection(COLECOES.PAGAMENTOS).where('alunoId', '==', id).get();
    pgtos.docs.forEach(d => d.ref.delete());

    showToast('Aluno excluído.', 'success');
    await carregarAlunos();
    await atualizarDashboard();
  } catch (err) {
    showToast('Erro ao excluir: ' + err.message, 'error');
  }
}

// ============================================================
// FILTROS
// ============================================================

function filtrarAlunos() {
  const busca  = document.getElementById('busca-aluno').value.toLowerCase();
  const plano  = document.getElementById('filtro-plano').value;
  const status = document.getElementById('filtro-status-aluno').value;

  const filtrados = todosAlunos.filter(a => {
    const matchNome   = !busca || a.nome?.toLowerCase().includes(busca);
    const matchPlano  = !plano || a.plano === plano;
    const matchStatus = !status || a.status === status;
    return matchNome && matchPlano && matchStatus;
  });

  renderTabela(filtrados);
}

function filtrarPagamentos() {
  const busca  = document.getElementById('busca-pgto').value.toLowerCase();
  const status = document.getElementById('filtro-status-pgto').value;
  const mes    = document.getElementById('filtro-mes-pgto').value;

  const filtrados = todosPagamentos.filter(p => {
    const aluno = todosAlunos.find(a => a.id === p.alunoId);
    const matchNome   = !busca || aluno?.nome?.toLowerCase().includes(busca) || p.alunoNome?.toLowerCase().includes(busca);
    const matchStatus = !status || p.status === status;
    let matchMes = true;
    if (mes && p.vencimento) {
      const d = p.vencimento.toDate ? p.vencimento.toDate() : new Date(p.vencimento);
      const mStr = `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`;
      matchMes = mStr === mes;
    }
    return matchNome && matchStatus && matchMes;
  });

  renderPagamentos(filtrados);
}


// ============================================================
// DASHBOARD
// ============================================================

async function atualizarDashboard() {
  const alunos = todosAlunos;
  const pgtos  = todosPagamentos;

  const agora = new Date();
  const mesAtual = agora.getMonth();
  const anoAtual = agora.getFullYear();

  const pagos       = pgtos.filter(p => p.status === 'Pago');
  const pendentes   = pgtos.filter(p => p.status === 'Pendente');
  const vencidos    = pgtos.filter(p => p.status === 'Vencido');
  const arrecadado  = pagos.reduce((s, p) => s + (p.valor || 0), 0);
  const ativos      = alunos.filter(a => a.status === 'Ativo');
  const inadimp     = alunos.filter(a => {
    const dias = diasParaVencer(a.vencimento);
    return dias !== null && dias < 0;
  });

  const novosMes = alunos.filter(a => {
    if (!a.criadoEm) return false;
    const d = a.criadoEm.toDate ? a.criadoEm.toDate() : new Date(a.criadoEm);
    return d.getMonth() === mesAtual && d.getFullYear() === anoAtual;
  });

  // Atualizar cards
  document.getElementById('stat-total-alunos').textContent  = alunos.length;
  document.getElementById('stat-pagos').textContent         = pagos.length;
  document.getElementById('stat-pendentes').textContent     = pendentes.length;
  document.getElementById('stat-vencidos').textContent      = vencidos.length;
  document.getElementById('stat-arrecadado').textContent    = formatMoney(arrecadado);
  document.getElementById('stat-novos-mes').textContent     = novosMes.length;
  document.getElementById('stat-ativos').textContent        = ativos.length;
  document.getElementById('stat-inadimplentes').textContent = inadimp.length;

  // Tabela recentes
  const recentes = alunos.slice(0, 8);
  document.getElementById('tabela-recentes').innerHTML = recentes.map(a => `
    <tr>
      <td>
        <div class="student-name-cell">
          <div class="avatar" style="width:32px;height:32px;font-size:12px">${getInitials(a.nome)}</div>
          <div class="name">${sanitize(a.nome)}</div>
        </div>
      </td>
      <td><span class="badge badge-info">${PLANOS[a.plano]?.label || '—'}</span></td>
      <td>${a.vencimento ? formatDate(a.vencimento) : '—'}</td>
      <td>${getStatusBadge(a.status || 'Ativo')}</td>
      <td>
        <button class="btn btn-ghost btn-sm" onclick="editarAluno('${a.id}')">✏️</button>
        <button class="btn btn-ghost btn-sm" onclick="verHistorico('${a.id}')">📋</button>
      </td>
    </tr>
  `).join('') || '<tr><td colspan="5" style="text-align:center;color:var(--text-muted);padding:30px">Nenhum aluno</td></tr>';

  renderGraficos(alunos, pgtos);
  renderFinanceiro();
}

// ============================================================
// GRÁFICOS
// ============================================================

function getChartDefaults() {
  return {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: {
        labels: { color: 'rgba(232,244,255,0.7)', font: { family: 'Rajdhani', size: 12 } }
      }
    },
    scales: {
      x: { ticks: { color: 'rgba(232,244,255,0.5)' }, grid: { color: 'rgba(255,255,255,0.04)' } },
      y: { ticks: { color: 'rgba(232,244,255,0.5)' }, grid: { color: 'rgba(255,255,255,0.04)' } }
    }
  };
}

function renderGraficos(alunos, pgtos) {
  // Cores neon
  const cores = ['#00d4ff', '#7b2fff', '#00ff88', '#ffaa00', '#ff3366'];

  // 1. Alunos por plano (Doughnut)
  const contPlanos = {};
  alunos.forEach(a => {
    const label = PLANOS[a.plano]?.label || a.plano || 'Sem plano';
    contPlanos[label] = (contPlanos[label] || 0) + 1;
  });

  const ctxPlanos = document.getElementById('chart-planos');
  if (chartPlanos) chartPlanos.destroy();
  chartPlanos = new Chart(ctxPlanos, {
    type: 'doughnut',
    data: {
      labels: Object.keys(contPlanos),
      datasets: [{ data: Object.values(contPlanos), backgroundColor: cores, borderWidth: 0 }]
    },
    options: {
      responsive: true, maintainAspectRatio: false,
      plugins: {
        legend: { labels: { color: 'rgba(232,244,255,0.7)', font: { family: 'Rajdhani', size: 12 } } }
      },
      cutout: '65%'
    }
  });

  // 2. Status de pagamentos (Bar)
  const pagos     = pgtos.filter(p => p.status === 'Pago').length;
  const pendentes = pgtos.filter(p => p.status === 'Pendente').length;
  const vencidos  = pgtos.filter(p => p.status === 'Vencido').length;

  const ctxStatus = document.getElementById('chart-status');
  if (chartStatus) chartStatus.destroy();
  chartStatus = new Chart(ctxStatus, {
    type: 'bar',
    data: {
      labels: ['Pagos', 'Pendentes', 'Vencidos'],
      datasets: [{
        data: [pagos, pendentes, vencidos],
        backgroundColor: ['rgba(0,255,136,0.7)', 'rgba(255,170,0,0.7)', 'rgba(255,51,102,0.7)'],
        borderRadius: 8, borderWidth: 0
      }]
    },
    options: { ...getChartDefaults(), plugins: { legend: { display: false } } }
  });

  // 3. Crescimento de alunos (Line)
  const meses = [];
  const contsMeses = [];
  for (let i = 5; i >= 0; i--) {
    const d = new Date();
    d.setMonth(d.getMonth() - i);
    const label = d.toLocaleDateString('pt-BR', { month: 'short', year: '2-digit' });
    meses.push(label);
    const count = alunos.filter(a => {
      if (!a.criadoEm) return false;
      const dc = a.criadoEm.toDate ? a.criadoEm.toDate() : new Date(a.criadoEm);
      return dc.getMonth() === d.getMonth() && dc.getFullYear() === d.getFullYear();
    }).length;
    contsMeses.push(count);
  }

  const ctxCres = document.getElementById('chart-crescimento');
  if (chartCrescimento) chartCrescimento.destroy();
  chartCrescimento = new Chart(ctxCres, {
    type: 'line',
    data: {
      labels: meses,
      datasets: [{
        label: 'Novos alunos',
        data: contsMeses,
        borderColor: '#00d4ff',
        backgroundColor: 'rgba(0,212,255,0.1)',
        fill: true,
        tension: 0.4,
        pointBackgroundColor: '#00d4ff',
        pointRadius: 5
      }]
    },
    options: getChartDefaults()
  });

  // 4. Faturamento mensal (Bar)
  const fatMeses = [];
  const fatVals  = [];
  for (let i = 5; i >= 0; i--) {
    const d = new Date();
    d.setMonth(d.getMonth() - i);
    const label = d.toLocaleDateString('pt-BR', { month: 'short', year: '2-digit' });
    fatMeses.push(label);
    const total = pgtos.filter(p => {
      if (p.status !== 'Pago' || !p.vencimento) return false;
      const dv = p.vencimento.toDate ? p.vencimento.toDate() : new Date(p.vencimento);
      return dv.getMonth() === d.getMonth() && dv.getFullYear() === d.getFullYear();
    }).reduce((s, p) => s + (p.valor || 0), 0);
    fatVals.push(total);
  }

  const ctxFat = document.getElementById('chart-faturamento');
  if (chartFaturamento) chartFaturamento.destroy();
  chartFaturamento = new Chart(ctxFat, {
    type: 'bar',
    data: {
      labels: fatMeses,
      datasets: [{
        label: 'Faturamento (R$)',
        data: fatVals,
        backgroundColor: 'rgba(0,212,255,0.6)',
        borderRadius: 8, borderWidth: 0
      }]
    },
    options: getChartDefaults()
  });
}

// ============================================================
// FINANCEIRO
// ============================================================

function renderFinanceiro() {
  const pgtos    = todosPagamentos;
  const pagos    = pgtos.filter(p => p.status === 'Pago');
  const pendentes= pgtos.filter(p => p.status === 'Pendente');
  const vencidos = pgtos.filter(p => p.status === 'Vencido');

  const totalArr  = pagos.reduce((s,p) => s+(p.valor||0), 0);
  const totalPend = pendentes.reduce((s,p) => s+(p.valor||0), 0);
  const totalVenc = vencidos.reduce((s,p) => s+(p.valor||0), 0);

  // Previsão mensal: valor total dos alunos ativos / mês
  const previsao = todosAlunos.filter(a => a.status === 'Ativo')
    .reduce((s, a) => s + (PLANOS[a.plano]?.valor || 0) / (PLANOS[a.plano]?.dias || 30) * 30, 0);

  document.getElementById('fin-arrecadado').textContent = formatMoney(totalArr);
  document.getElementById('fin-pendente').textContent   = formatMoney(totalPend);
  document.getElementById('fin-vencido').textContent    = formatMoney(totalVenc);
  document.getElementById('fin-previsao').textContent   = formatMoney(previsao);

  // Gráfico inadimplência por plano
  const inadPorPlano = {};
  todosAlunos.forEach(a => {
    const dias = diasParaVencer(a.vencimento);
    if (dias !== null && dias < 0) {
      const label = PLANOS[a.plano]?.label || 'Sem plano';
      inadPorPlano[label] = (inadPorPlano[label] || 0) + 1;
    }
  });

  const ctxInad = document.getElementById('chart-inadimplencia');
  if (ctxInad) {
    if (chartInadimplencia) chartInadimplencia.destroy();
    chartInadimplencia = new Chart(ctxInad, {
      type: 'pie',
      data: {
        labels: Object.keys(inadPorPlano),
        datasets: [{
          data: Object.values(inadPorPlano),
          backgroundColor: ['rgba(255,51,102,0.7)', 'rgba(255,170,0,0.7)', 'rgba(123,47,255,0.7)'],
          borderWidth: 0
        }]
      },
      options: { responsive:true, maintainAspectRatio:false, plugins:{ legend:{ labels:{ color:'rgba(232,244,255,0.7)', font:{family:'Rajdhani',size:12} } } } }
    });
  }

  // Gráfico receita
  const ctxRec = document.getElementById('chart-receita');
  if (ctxRec) {
    if (chartReceita) chartReceita.destroy();
    chartReceita = new Chart(ctxRec, {
      type: 'doughnut',
      data: {
        labels: ['Arrecadado', 'Pendente', 'Vencido'],
        datasets: [{
          data: [totalArr, totalPend, totalVenc],
          backgroundColor: ['rgba(0,255,136,0.7)', 'rgba(255,170,0,0.7)', 'rgba(255,51,102,0.7)'],
          borderWidth: 0
        }]
      },
      options: { responsive:true, maintainAspectRatio:false, cutout:'65%', plugins:{ legend:{ labels:{ color:'rgba(232,244,255,0.7)', font:{family:'Rajdhani',size:12} } } } }
    });
  }
}

// ============================================================
// SISTEMA DE VENCIMENTO AUTOMÁTICO
// ============================================================

async function atualizarStatusVencidos() {
  const hoje = new Date();
  hoje.setHours(0,0,0,0);

  const batch = db.batch();
  let mudancas = 0;

  todosAlunos.forEach(a => {
    if (!a.vencimento) return;
    const venc = a.vencimento.toDate ? a.vencimento.toDate() : new Date(a.vencimento);
    venc.setHours(0,0,0,0);

    if (venc < hoje) {
      const ref = db.collection(COLECOES.ALUNOS).doc(a.id);
      batch.update(ref, { statusPgto: 'Vencido' });
      mudancas++;
    }
  });

  todosPagamentos.forEach(p => {
    if (!p.vencimento || p.status === 'Pago') return;
    const venc = p.vencimento.toDate ? p.vencimento.toDate() : new Date(p.vencimento);
    venc.setHours(0,0,0,0);

    if (venc < hoje && p.status !== 'Vencido') {
      const ref = db.collection(COLECOES.PAGAMENTOS).doc(p.id);
      batch.update(ref, { status: 'Vencido' });
      mudancas++;
    }
  });

  if (mudancas > 0) {
    await batch.commit();
    console.log(`✅ ${mudancas} status atualizados automaticamente.`);
  }
}

// ============================================================
// PAGAMENTOS — AÇÕES
// ============================================================

async function aprovarPgto(id) {
  const ok = await confirmar('Marcar este pagamento como PAGO?');
  if (!ok) return;

  try {
    const pgto = todosPagamentos.find(p => p.id === id);
    await db.collection(COLECOES.PAGAMENTOS).doc(id).update({ status: 'Pago' });

    // Renovar vencimento do aluno
    if (pgto?.alunoId && pgto?.plano) {
      const novoVenc = calcularVencimento(pgto.plano, new Date());
      await db.collection(COLECOES.ALUNOS).doc(pgto.alunoId).update({
        vencimento: firebase.firestore.Timestamp.fromDate(novoVenc)
      });
    }

    const aluno = todosAlunos.find(a => a.id === pgto?.alunoId);
    await criarNotificacao('✅ Pagamento aprovado', `Pagamento de ${aluno?.nome || 'aluno'} foi aprovado.`, 'success');
    await registrarHistorico(pgto.alunoId, aluno?.nome || '', 'Pagamento', `Pagamento aprovado — ${formatMoney(pgto.valor)}`);

    showToast('Pagamento aprovado!', 'success');
    await carregarAlunos();
    renderPagamentos(todosPagamentos);
  } catch (err) {
    showToast('Erro: ' + err.message, 'error');
  }
}

async function rejeitarPgto(id) {
  const ok = await confirmar('Marcar este pagamento como VENCIDO/REJEITADO?');
  if (!ok) return;

  try {
    await db.collection(COLECOES.PAGAMENTOS).doc(id).update({ status: 'Vencido' });
    const pgto  = todosPagamentos.find(p => p.id === id);
    const aluno = todosAlunos.find(a => a.id === pgto?.alunoId);
    await criarNotificacao('❌ Pagamento rejeitado', `Pagamento de ${aluno?.nome || 'aluno'} foi rejeitado.`, 'error');

    showToast('Pagamento marcado como vencido.', 'warning');
    await carregarAlunos();
    renderPagamentos(todosPagamentos);
  } catch (err) {
    showToast('Erro: ' + err.message, 'error');
  }
}

// ============================================================
// COMPROVANTES
// ============================================================

function abrirUploadComp(pgtoId, alunoId) {
  compPgtoIdAtual  = pgtoId;
  compAlunoIdAtual = alunoId;
  document.getElementById('comp-aluno-id').value = alunoId;
  document.getElementById('comp-pgto-id').value  = pgtoId;
  document.getElementById('comp-img-preview').innerHTML = '';
  document.getElementById('comp-file').value = '';
  openModal('modal-comprovante');
}

function previewComprovante(input) {
  const file = input.files[0];
  if (!file) return;
  const preview = document.getElementById('comp-img-preview');
  if (file.type.startsWith('image/')) {
    const reader = new FileReader();
    reader.onload = e => {
      preview.innerHTML = `<img src="${e.target.result}" style="max-width:100%;border-radius:8px;margin-bottom:8px" />`;
    };
    reader.readAsDataURL(file);
  } else {
    preview.innerHTML = `<div class="badge badge-info">📄 ${file.name}</div>`;
  }
}

async function uploadComprovante() {
  const file   = document.getElementById('comp-file').files[0];
  const pgtoId = document.getElementById('comp-pgto-id').value;

  if (!file) { showToast('Selecione um arquivo.', 'warning'); return; }

  showToast('Enviando comprovante...', 'info');

  try {
    const path = `comprovantes/${pgtoId}/${Date.now()}_${file.name}`;
    const ref  = storage.ref(path);
    await ref.put(file);
    const url  = await ref.getDownloadURL();

    await db.collection(COLECOES.PAGAMENTOS).doc(pgtoId).update({
      comprovanteUrl: url,
      comprovanteEnviadoEm: firebase.firestore.FieldValue.serverTimestamp(),
      status: 'Pendente'
    });

    showToast('Comprovante enviado! Aguarde aprovação.', 'success');
    closeModal('modal-comprovante');
    await carregarAlunos();
    renderPagamentos(todosPagamentos);
  } catch (err) {
    showToast('Erro no upload: ' + err.message, 'error');
  }
}

async function verComprovante(pgtoId, alunoId) {
  compPgtoIdAtual  = pgtoId;
  compAlunoIdAtual = alunoId;

  const pgto = todosPagamentos.find(p => p.id === pgtoId);
  if (!pgto?.comprovanteUrl) return;

  const content = document.getElementById('ver-comp-content');
  content.innerHTML = `<img src="${pgto.comprovanteUrl}" style="max-width:100%;border-radius:8px" onerror="this.outerHTML='<a href=\\'${pgto.comprovanteUrl}\\' target=\\'_blank\\' class=\\'btn btn-ghost\\'>📄 Abrir comprovante</a>'" />`;

  openModal('modal-ver-comprovante');
}

async function aprovarPagamento() {
  await aprovarPgto(compPgtoIdAtual);
  closeModal('modal-ver-comprovante');
}

async function rejeitarPagamento() {
  await rejeitarPgto(compPgtoIdAtual);
  closeModal('modal-ver-comprovante');
}

// Upload zone drag
const uploadZone = document.getElementById('upload-zone');
if (uploadZone) {
  uploadZone.addEventListener('dragover', e => { e.preventDefault(); uploadZone.classList.add('drag-over'); });
  uploadZone.addEventListener('dragleave', () => uploadZone.classList.remove('drag-over'));
  uploadZone.addEventListener('drop', e => {
    e.preventDefault();
    uploadZone.classList.remove('drag-over');
    const files = e.dataTransfer.files;
    if (files.length) {
      document.getElementById('comp-file').files = files;
      previewComprovante({ files });
    }
  });
}

// ============================================================
// HISTÓRICO
// ============================================================

async function verHistorico(alunoId) {
  const aluno = todosAlunos.find(a => a.id === alunoId);
  document.getElementById('historico-nome').textContent = `Aluno: ${aluno?.nome || ''}`;

  const lista = document.getElementById('lista-historico');
  lista.innerHTML = '<div style="color:var(--text-muted);text-align:center;padding:20px">Carregando...</div>';
  openModal('modal-historico');

  try {
    const snap = await db.collection(COLECOES.HISTORICO)
      .where('alunoId', '==', alunoId)
      .orderBy('data', 'desc')
      .limit(30)
      .get();

    if (snap.empty) {
      lista.innerHTML = '<div style="color:var(--text-muted);text-align:center;padding:20px">Nenhum histórico disponível.</div>';
      return;
    }

    lista.innerHTML = snap.docs.map(d => {
      const h = d.data();
      const dotClass = h.tipo === 'Pagamento' ? 'success' : h.tipo === 'Edição' ? 'warning' : '';
      return `<div class="timeline-item">
        <div class="timeline-dot ${dotClass}"></div>
        <div>
          <div class="timeline-date">${formatDate(h.data)} — <strong>${sanitize(h.tipo)}</strong></div>
          <div class="timeline-desc">${sanitize(h.descricao)}</div>
          ${h.valor ? `<div class="timeline-value">${formatMoney(h.valor)}</div>` : ''}
        </div>
      </div>`;
    }).join('');
  } catch (err) {
    lista.innerHTML = `<div style="color:var(--danger);padding:20px">Erro: ${err.message}</div>`;
  }
}

async function registrarHistorico(alunoId, nomeAluno, tipo, descricao, valor) {
  try {
    await db.collection(COLECOES.HISTORICO).add({
      alunoId,
      nomeAluno,
      tipo,
      descricao,
      valor: valor || null,
      data: firebase.firestore.FieldValue.serverTimestamp()
    });
  } catch (e) { console.warn('Histórico não salvo:', e); }
}

// ============================================================
// NOTIFICAÇÕES
// ============================================================

async function criarNotificacao(titulo, mensagem, tipo) {
  try {
    await db.collection(COLECOES.NOTIFICACOES).add({
      titulo, mensagem, tipo,
      lida: false,
      criadaEm: firebase.firestore.FieldValue.serverTimestamp()
    });
    carregarNotificacoesCount();
  } catch (e) { console.warn('Notificação não salva:', e); }
}

async function carregarNotificacoesCount() {
  try {
    const snap = await db.collection(COLECOES.NOTIFICACOES).where('lida', '==', false).get();
    const count = snap.size;
    const badge = document.getElementById('notif-count-badge');
    if (count > 0) {
      badge.textContent = count;
      badge.classList.remove('hidden');
    } else {
      badge.classList.add('hidden');
    }
  } catch (e) {}
}

async function carregarNotificacoes() {
  const lista = document.getElementById('lista-notificacoes');
  lista.innerHTML = '<div style="padding:20px;color:var(--text-muted);text-align:center">Carregando...</div>';

  try {
    const snap = await db.collection(COLECOES.NOTIFICACOES)
      .orderBy('criadaEm', 'desc')
      .limit(50)
      .get();

    if (snap.empty) {
      lista.innerHTML = `<div class="empty-state"><div class="empty-state-icon">🔔</div><div class="empty-state-text">Nenhuma notificação</div></div>`;
      return;
    }

    const icones = { success:'✅', error:'❌', warning:'⚠️', info:'ℹ️' };

    lista.innerHTML = snap.docs.map(d => {
      const n = d.data();
      const naoLida = !n.lida ? 'background:rgba(0,212,255,0.04);' : '';
      return `<div class="notif-item" style="${naoLida}">
        <div class="notif-item-icon">${icones[n.tipo] || '🔔'}</div>
        <div>
          <div class="notif-item-text"><strong>${sanitize(n.titulo)}</strong><br>${sanitize(n.mensagem)}</div>
          <div class="notif-item-time">${n.criadaEm ? formatDate(n.criadaEm) : '—'}</div>
        </div>
      </div>`;
    }).join('');
  } catch (err) {
    lista.innerHTML = `<div style="color:var(--danger);padding:20px">Erro: ${err.message}</div>`;
  }
}

async function marcarTodasLidas() {
  try {
    const snap = await db.collection(COLECOES.NOTIFICACOES).where('lida', '==', false).get();
    const batch = db.batch();
    snap.docs.forEach(d => batch.update(d.ref, { lida: true }));
    await batch.commit();
    showToast('Notificações marcadas como lidas.', 'success');
    carregarNotificacoes();
    carregarNotificacoesCount();
  } catch (err) {
    showToast('Erro: ' + err.message, 'error');
  }
}

// ============================================================
// EXPORTAR EXCEL
// ============================================================

function criarWorkbook(sheets) {
  const wb = XLSX.utils.book_new();
  sheets.forEach(({ nome, dados }) => {
    const ws = XLSX.utils.json_to_sheet(dados);
    // Larguras automáticas
    const cols = Object.keys(dados[0] || {});
    ws['!cols'] = cols.map(k => ({ wch: Math.max(k.length, 16) }));
    XLSX.utils.book_append_sheet(wb, ws, nome);
  });
  return wb;
}

function exportarAlunosExcel() {
  const dados = todosAlunos.map(a => ({
    'Nome':          a.nome || '',
    'Nascimento':    a.nascimento || '',
    'Telefone':      a.telefone || '',
    'Email':         a.email || '',
    'Plano':         PLANOS[a.plano]?.label || a.plano || '',
    'Valor (R$)':    (a.valor || 0).toFixed(2),
    'Início':        a.inicio || '',
    'Vencimento':    a.vencimento ? formatDate(a.vencimento) : '',
    'Status':        a.status || '',
    'Observações':   a.observacoes || '',
  }));

  if (!dados.length) { showToast('Nenhum dado para exportar.', 'warning'); return; }

  const wb = criarWorkbook([{ nome: 'Alunos', dados }]);
  XLSX.writeFile(wb, `academia_alunos_${new Date().toISOString().split('T')[0]}.xlsx`);
  showToast('Excel exportado com sucesso!', 'success');
}

function exportarPagamentosExcel() {
  const dados = todosPagamentos.map(p => {
    const aluno = todosAlunos.find(a => a.id === p.alunoId);
    return {
      'Aluno':         aluno?.nome || p.alunoNome || '',
      'Plano':         PLANOS[p.plano]?.label || p.plano || '',
      'Valor (R$)':    (p.valor || 0).toFixed(2),
      'Vencimento':    p.vencimento ? formatDate(p.vencimento) : '',
      'Status':        p.status || '',
      'Comprovante':   p.comprovanteUrl ? 'Sim' : 'Não',
    };
  });

  if (!dados.length) { showToast('Nenhum dado para exportar.', 'warning'); return; }

  const wb = criarWorkbook([{ nome: 'Pagamentos', dados }]);
  XLSX.writeFile(wb, `academia_pagamentos_${new Date().toISOString().split('T')[0]}.xlsx`);
  showToast('Excel exportado!', 'success');
}

function exportarFinanceiroExcel() {
  const pagos     = todosPagamentos.filter(p => p.status === 'Pago');
  const pendentes = todosPagamentos.filter(p => p.status === 'Pendente');
  const vencidos  = todosPagamentos.filter(p => p.status === 'Vencido');

  const resumo = [{
    'Métrica':              'Total Arrecadado',
    'Valor (R$)':           pagos.reduce((s,p) => s+(p.valor||0), 0).toFixed(2),
  },{
    'Métrica':              'Total Pendente',
    'Valor (R$)':           pendentes.reduce((s,p) => s+(p.valor||0), 0).toFixed(2),
  },{
    'Métrica':              'Total Vencido',
    'Valor (R$)':           vencidos.reduce((s,p) => s+(p.valor||0), 0).toFixed(2),
  },{
    'Métrica':              'Total de Alunos',
    'Valor (R$)':           todosAlunos.length,
  }];

  const dadosPagos = pagos.map(p => {
    const aluno = todosAlunos.find(a => a.id === p.alunoId);
    return {
      'Aluno': aluno?.nome || '',
      'Plano': PLANOS[p.plano]?.label || '',
      'Valor (R$)': (p.valor||0).toFixed(2),
      'Vencimento': p.vencimento ? formatDate(p.vencimento) : '',
    };
  });

  const wb = criarWorkbook([
    { nome: 'Resumo Financeiro', dados: resumo },
    { nome: 'Pagamentos Recebidos', dados: dadosPagos.length ? dadosPagos : [{'Info':'Nenhum pagamento pago'}] }
  ]);

  XLSX.writeFile(wb, `academia_financeiro_${new Date().toISOString().split('T')[0]}.xlsx`);
  showToast('Relatório financeiro exportado!', 'success');
}

function exportarInadimplentesExcel() {
  const inadimp = todosAlunos.filter(a => {
    const dias = diasParaVencer(a.vencimento);
    return dias !== null && dias < 0;
  });

  if (!inadimp.length) { showToast('Nenhum inadimplente encontrado.', 'info'); return; }

  const dados = inadimp.map(a => ({
    'Nome':       a.nome || '',
    'Telefone':   a.telefone || '',
    'Email':      a.email || '',
    'Plano':      PLANOS[a.plano]?.label || '',
    'Vencimento': a.vencimento ? formatDate(a.vencimento) : '',
    'Dias Atraso': Math.abs(diasParaVencer(a.vencimento) || 0),
    'Valor (R$)': (a.valor||0).toFixed(2),
  }));

  const wb = criarWorkbook([{ nome: 'Inadimplentes', dados }]);
  XLSX.writeFile(wb, `academia_inadimplentes_${new Date().toISOString().split('T')[0]}.xlsx`);
  showToast('Lista de inadimplentes exportada!', 'success');
}

function exportarAtivosExcel() {
  const ativos = todosAlunos.filter(a => a.status === 'Ativo');

  if (!ativos.length) { showToast('Nenhum aluno ativo.', 'info'); return; }

  const dados = ativos.map(a => ({
    'Nome':       a.nome || '',
    'Telefone':   a.telefone || '',
    'Email':      a.email || '',
    'Plano':      PLANOS[a.plano]?.label || '',
    'Vencimento': a.vencimento ? formatDate(a.vencimento) : '',
    'Valor (R$)': (a.valor||0).toFixed(2),
  }));

  const wb = criarWorkbook([{ nome: 'Alunos Ativos', dados }]);
  XLSX.writeFile(wb, `academia_ativos_${new Date().toISOString().split('T')[0]}.xlsx`);
  showToast('Lista de ativos exportada!', 'success');
}

// Abrir modal de novo aluno com form limpo
document.querySelectorAll('[onclick*="openModal(\'modal-aluno\')"]').forEach(btn => {
  btn.addEventListener('click', limparFormAluno);
});
async function carregarLeads() {
  const lista = document.getElementById('lista-leads');

  if (!lista) return;

  lista.innerHTML = 'Carregando leads...';

  try {

    const snapshot = await db.collection('leads').get();

    if (snapshot.empty) {
      lista.innerHTML = '<p>Nenhum lead encontrado</p>';
      return;
    }

    let html = '';

    snapshot.forEach(doc => {

      const lead = doc.data();

      html += `
        <div class="glass-card" style="padding:20px;margin-bottom:15px">
          <h3>${lead.nome || 'Sem nome'}</h3>

          <p><strong>Telefone:</strong> ${lead.telefone || '-'}</p>

          <p><strong>Modalidade:</strong> ${lead.modalidade || '-'}</p>

          <button class="btn btn-success"
            onclick="matricularAluno('${doc.id}')">
            ✅ Matricular
          </button>
        </div>
      `;
    });

    lista.innerHTML = html;

  } catch (error) {
    console.error(error);
    lista.innerHTML = 'Erro ao carregar leads';
  }
}
async function carregarLeads() {
  const lista = document.getElementById('lista-leads');

  if (!lista) return;

  lista.innerHTML = 'Carregando leads...';

  try {

    const snapshot = await db.collection('leads').get();

    if (snapshot.empty) {
      lista.innerHTML = '<p>Nenhum lead encontrado</p>';
      return;
    }

    let html = '';

    snapshot.forEach(doc => {

      const lead = doc.data();

      html += `
        <div class="glass-card" style="padding:20px;margin-bottom:15px">
          <h3>${lead.nome || 'Sem nome'}</h3>

          <p><strong>Telefone:</strong> ${lead.telefone || '-'}</p>

          <p><strong>Modalidade:</strong> ${lead.modalidade || '-'}</p>

          <button class="btn btn-success"
            onclick="matricularAluno('${doc.id}')">
            ✅ Matricular
          </button>
        </div>
      `;
    });

    lista.innerHTML = html;

  } catch (error) {
    console.error(error);
    lista.innerHTML = 'Erro ao carregar leads';
  }
}
window.matricularAluno = async function(leadId) {

  try {

    const leadDoc = await db.collection('leads').doc(leadId).get();

    if (!leadDoc.exists) {
      alert('Lead não encontrado');
      return;
    }

    const lead = leadDoc.data();

    // DEFINIR VALOR PELO PLANO
    let valor = 0;

    if (lead.modalidade === 'mensal') {
      valor = 99.90;
    }

    if (lead.modalidade === 'trimestral') {
      valor = 269.90;
    }

    if (lead.modalidade === 'anual') {
      valor = 959.90;
    }

    // DATA DE HOJE
    const hoje = new Date();

    // VENCIMENTO +30 DIAS
    const vencimento = new Date();
    vencimento.setDate(hoje.getDate() + 30);

    // CRIAR ALUNO
    await db.collection('alunos').add({

      nome: lead.nome || '',
      nascimento: lead.nascimento || '',
      telefone: lead.telefone || '',
      modalidade: lead.modalidade || '',

      valorMensalidade: valor,

      statusPagamento: 'Pendente',

      statusAluno: 'Ativo',

      dataInicio: hoje,

      vencimento: vencimento,

      criadoEm: firebase.firestore.FieldValue.serverTimestamp()

    });

    // APAGAR LEAD
    await db.collection('leads').doc(leadId).delete();

    alert('Aluno matriculado com sucesso!');

    carregarLeads();
    carregarAlunos();

  } catch (error) {

    console.error(error);
    alert('Erro ao matricular');

  }

};carregarLeads();
