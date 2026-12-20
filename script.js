'use strict';

/* ==========================================================
   CONFIGURAÇÃO CENTRAL — edite aqui para mudar regras da ficha
   ========================================================== */
const P = (id, nome, attr) => ({ id, nome, attr }); // attr = id do atributo associado
const CONFIG = {
  versao: 1,
  chave: 'foldan.ficha',
  attrMax: 10,
  attrMaxCriacao: 5,
  periciaMax: 5,
  niveis: ['Muito ruim', 'Ruim', 'Mediano', 'Bom', 'Ótimo', 'Prodígio'],
  atributos: [
    { id: 'forca', nome: 'Força' }, { id: 'constituicao', nome: 'Constituição' },
    { id: 'mente', nome: 'Mente' }, { id: 'destreza', nome: 'Destreza' },
    { id: 'razao', nome: 'Razão' }, { id: 'fe', nome: 'Fé' }, { id: 'carisma', nome: 'Carisma' },
  ],
  // Associação perícia → atributo (terceiro argumento de P)
  categorias: [
    { nome: 'Combate', pericias: [P('espadas', 'Espadas', 'forca'), P('lancas', 'Lanças', 'destreza'), P('machados', 'Machados', 'forca'), P('arquearia', 'Arquearia', 'destreza'), P('iniciativa', 'Iniciativa', 'destreza')] },
    { nome: 'Magia', pericias: [P('elemental', 'Elemental', 'mente'), P('obscuro', 'Obscuro', 'fe'), P('arcanismo', 'Arcanismo', 'razao')] },
    { nome: 'Conhecimento', pericias: [P('religiao', 'Religião', 'fe'), P('historia', 'História', 'razao'), P('natureza', 'Natureza', 'razao'), P('medicina', 'Medicina', 'razao'), P('alquimia', 'Alquimia', 'razao')] },
    { nome: 'Social', pericias: [P('enganacao', 'Enganação', 'carisma'), P('diplomacia', 'Diplomacia', 'carisma'), P('intimidacao', 'Intimidação', 'carisma'), P('intuicao', 'Intuição', 'mente')] },
    { nome: 'Exploração', pericias: [P('sobrevivencia', 'Sobrevivência', 'constituicao'), P('furtividade', 'Furtividade', 'destreza'), P('percepcao', 'Percepção', 'mente'), P('investigacao', 'Investigação', 'razao')] },
    { nome: 'Técnicas', pericias: [P('atletismo', 'Atletismo', 'constituicao'), P('prestidigitacao', 'Prestidigitação', 'destreza'), P('oficio', 'Ofício', 'destreza'), P('adestramento', 'Adestramento', 'carisma')] },
  ],
};
const PERICIAS = Object.fromEntries(CONFIG.categorias.flatMap(c => c.pericias).map(p => [p.id, p]));
const ATTR_NOME = Object.fromEntries(CONFIG.atributos.map(a => [a.id, a.nome]));

/* ======================= REGRAS (cálculos puros) ======================= */
const Regras = {
  manaMax: a => 10 + a.mente * 4,
  vidaMax: a => 10 + a.constituicao * 4,
  soma: o => Object.values(o).reduce((s, v) => s + v, 0),
  d20: () => 1 + Math.floor(Math.random() * 20),
};
const RECURSOS = [
  { id: 'vida', nome: 'Vida', max: Regras.vidaMax },
  { id: 'mana', nome: 'Mana', max: Regras.manaMax },
];

/* ======================= ESTADO E VALIDAÇÃO ======================= */
const mapa = (lista, v) => Object.fromEntries(lista.map(x => [x.id, v]));
const padrao = () => ({
  versao: CONFIG.versao, criacao: true,
  info: { nome: '', jogador: '', raca: '', casa: '', nivel: 1, descricao: '' },
  atributos: mapa(CONFIG.atributos, 0), pericias: mapa(Object.values(PERICIAS), 0),
  recursos: { vida: 10, mana: 10, vidaMax: 10, manaMax: 10 }, skills: [],
});
const limitar = (n, min, max) => Math.min(max, Math.max(min, n));
const novoId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

function ajustarRecursos(s) {
  RECURSOS.forEach(r => {
    const max = r.max(s.atributos);
    s.recursos[r.id + 'Max'] = max;
    s.recursos[r.id] = limitar(s.recursos[r.id], 0, max);
  });
}

const Validar = {
  inteiro(v, min, max, rot) {
    const n = Number(v);
    if (v === '' || v == null || !Number.isInteger(n) || n < min || n > max)
      throw new Error(`${rot}: valor inválido (${v ?? 'vazio'}). Use um inteiro de ${min} a ${max}.`);
    return n;
  },
  ficha(d) {
    if (!d || typeof d !== 'object') throw new Error('Formato de ficha inválido.');
    if (d.versao !== CONFIG.versao) throw new Error('Versão de ficha não suportada.');
    const s = padrao(), i = d.info || {};
    s.criacao = d.criacao === true;
    ['nome', 'jogador', 'raca', 'casa', 'descricao'].forEach(k => (s.info[k] = String(i[k] ?? '').slice(0, 5000)));
    s.info.nivel = this.inteiro(i.nivel, 1, 99, 'Nível');
    CONFIG.atributos.forEach(a => (s.atributos[a.id] = this.inteiro(d.atributos?.[a.id], 0, CONFIG.attrMax, a.nome)));
    Object.values(PERICIAS).forEach(p => (s.pericias[p.id] = this.inteiro(d.pericias?.[p.id], 0, CONFIG.periciaMax, p.nome)));
    RECURSOS.forEach(r => (s.recursos[r.id] = this.inteiro(d.recursos?.[r.id], 0, 99999, r.nome)));
    if (Object.values(s.atributos).some(v => v > CONFIG.attrMaxCriacao)) s.criacao = false;
    if (!Array.isArray(d.skills)) throw new Error('Lista de skills inválida.');
    s.skills = d.skills.map((k, n) => {
      const nome = String(k?.nome ?? '').trim();
      if (!nome) throw new Error(`Skill ${n + 1}: nome vazio.`);
      const c = k.custo == null || k.custo === '' ? null : this.inteiro(k.custo, 0, 99999, `Custo da skill "${nome}"`);
      return { id: k.id || novoId(), nome, descricao: String(k.descricao ?? ''), custo: c };
    });
    ajustarRecursos(s);
    return s;
  },
};

/* ======================= PERSISTÊNCIA ======================= */
const Armazenamento = {
  carregar() {
    let bruto = null;
    try {
      bruto = localStorage.getItem(CONFIG.chave);
      return bruto ? Validar.ficha(JSON.parse(bruto)) : null;
    } catch (e) {
      try { localStorage.setItem(CONFIG.chave + '.backup', bruto); } catch (_) { /* sem espaço */ }
      return { erro: true };
    }
  },
  salvar(s) {
    try { localStorage.setItem(CONFIG.chave, JSON.stringify(s)); return true; } catch (e) { return false; }
  },
};

/* ======================= CSV (exportar e importar) ======================= */
const CABECALHO = ['tipo', 'chave', 'valor', 'extra1', 'extra2'];
const CSV = {
  esc: v => { v = String(v ?? ''); return /[",\r\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; },
  gerar(s) {
    const L = [CABECALHO, ['meta', 'versao', s.versao], ['meta', 'criacao', s.criacao]];
    Object.entries(s.info).forEach(([k, v]) => L.push(['info', k, v]));
    CONFIG.atributos.forEach(a => L.push(['atributo', a.id, s.atributos[a.id]]));
    Object.values(PERICIAS).forEach(p => L.push(['pericia', p.id, s.pericias[p.id]]));
    RECURSOS.forEach(r => L.push(['recurso', r.id, s.recursos[r.id], s.recursos[r.id + 'Max']]));
    s.skills.forEach((k, n) => L.push(['skill', n + 1, k.nome, k.descricao, k.custo ?? '']));
    return '\ufeff' + L.map(l => l.map(CSV.esc).join(',')).join('\r\n');
  },
  parse(t) {
    t = t.replace(/^\ufeff/, '');
    const rows = []; let r = [], c = '', q = false;
    for (let i = 0; i < t.length; i++) {
      const ch = t[i];
      if (q) {
        if (ch === '"') { if (t[i + 1] === '"') { c += '"'; i++; } else q = false; } else c += ch;
      } else if (ch === '"') q = true;
      else if (ch === ',') { r.push(c); c = ''; }
      else if (ch === '\n' || ch === '\r') { if (ch === '\r' && t[i + 1] === '\n') i++; r.push(c); rows.push(r); r = []; c = ''; }
      else c += ch;
    }
    if (q) throw new Error('Aspas não fechadas no arquivo.');
    if (c !== '' || r.length) { r.push(c); rows.push(r); }
    return rows.filter(x => x.length > 1 || x[0] !== '');
  },
  paraFicha(texto) {
    const rows = CSV.parse(texto);
    if (!rows.length || rows[0].join() !== CABECALHO.join()) throw new Error('O arquivo não parece uma ficha de Foldan exportada.');
    const d = { info: {}, atributos: {}, pericias: {}, recursos: {}, skills: [] };
    for (const [tipo, chave, valor, e1, e2] of rows.slice(1)) {
      if (tipo === 'meta') { if (chave === 'versao') d.versao = Number(valor); else if (chave === 'criacao') d.criacao = valor === 'true'; }
      else if (tipo === 'info') d.info[chave] = valor;
      else if (tipo === 'atributo') d.atributos[chave] = valor;
      else if (tipo === 'pericia') d.pericias[chave] = valor;
      else if (tipo === 'recurso') d.recursos[chave] = valor;
      else if (tipo === 'skill') d.skills.push({ nome: valor, descricao: e1, custo: e2 });
      else throw new Error(`Linha desconhecida: "${tipo}".`);
    }
    return Validar.ficha(d);
  },
};

/* ======================= INTERFACE ======================= */
const $ = (s, r = document) => r.querySelector(s);
const el = (t, p = {}, ...k) => { const n = Object.assign(document.createElement(t), p); n.append(...k); return n; };
let S = padrao(), editando = null, tAviso, tDado, ultimaPericia = null;
const TEMAS = {
  'escuro-floresta': 'escuro',
  'escuro-vinho': 'escuro',
  'escuro-oceano': 'escuro',
  'claro-pergaminho': 'claro',
  'claro-neve': 'claro',
  'claro-salvia': 'claro',
};
const PALETAS = {
  escuro: ['escuro-floresta', 'escuro-vinho', 'escuro-oceano'],
  claro: ['claro-pergaminho', 'claro-neve', 'claro-salvia'],
};

function aplicarTema(tema, salvar = true) {
  if (!Object.prototype.hasOwnProperty.call(TEMAS, tema)) tema = 'escuro-floresta';
  document.documentElement.dataset.tema = tema;
  $('#paleta').value = tema;
  $('#alternarTema').textContent = TEMAS[tema] === 'claro' ? 'Ativar modo escuro' : 'Ativar modo claro';
  if (salvar) {
    try { localStorage.setItem('foldan.tema', tema); }
    catch (_) { aviso('Não foi possível salvar a paleta no navegador.'); }
  }
}

function aviso(m) {
  const a = $('#aviso'); a.textContent = m; a.classList.add('on');
  clearTimeout(tAviso); tAviso = setTimeout(() => a.classList.remove('on'), 3800);
}
const attrMax = () => (S.criacao ? CONFIG.attrMaxCriacao : CONFIG.attrMax);
const setVal = (inp, v, forcar) => { if (forcar || document.activeElement !== inp) inp.value = v; };

function montar() {
  $('#atributos').innerHTML = CONFIG.atributos.map(a =>
    `<label class="linha"><span>${a.nome}</span><input type="number" min="0" data-attr="${a.id}"></label>`).join('');
  $('#recursos').innerHTML = RECURSOS.map(r => `
    <div class="rec" data-rec="${r.id}">
      <div class="rec-topo"><strong>${r.nome}</strong><span><input type="number" min="0" data-cur="${r.id}" aria-label="${r.nome} atual"> / <b data-max></b></span></div>
      <div class="barra"><i></i></div>
      <div class="rec-bt">${[-5, -1, 1, 5].map(n => `<button type="button" data-d="${n}" aria-label="${n > 0 ? 'Aumentar' : 'Diminuir'} ${r.nome} em ${Math.abs(n)}">${n > 0 ? '+' : '−'}${Math.abs(n)}</button>`).join('')}</div>
    </div>`).join('');
  $('#pericias').innerHTML = CONFIG.categorias.map(c => `
    <div><h3>${c.nome}</h3>${c.pericias.map(p => `
      <div class="per"><button type="button" data-roll="${p.id}" title="Testar ${p.nome}">${p.nome}</button>
      <span class="at" data-at="${p.id}"></span>
      <input type="number" min="0" max="${CONFIG.periciaMax}" data-per="${p.id}" aria-label="${p.nome}"></div>`).join('')}</div>`).join('');
  $('#categoriaRadar').innerHTML = '<option value="todas">Todas as perícias</option>' +
    CONFIG.categorias.map(c => `<option value="${c.nome}">${c.nome}</option>`).join('');
}

function desenharRadar(container, itens, maximo, titulo, compacto = false) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  const centro = { x: 300, y: 270 }, raio = 185;
  const criar = (nome, atributos = {}) => {
    const node = document.createElementNS(ns, nome);
    Object.entries(atributos).forEach(([chave, valor]) => node.setAttribute(chave, valor));
    return node;
  };
  const pontos = (escala) => itens.map((item, i) => {
    const angulo = -Math.PI / 2 + i * (2 * Math.PI / itens.length);
    const valor = item.valor / maximo * raio * escala;
    return { x: centro.x + Math.cos(angulo) * valor, y: centro.y + Math.sin(angulo) * valor, angulo };
  });

  svg.setAttribute('viewBox', '0 0 600 540');
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-labelledby', `${container.id}-titulo ${container.id}-descricao`);
  svg.append(
    criar('title', { id: `${container.id}-titulo` }),
    criar('desc', { id: `${container.id}-descricao` }),
  );
  svg.children[0].textContent = titulo;
  svg.children[1].textContent = `Gráfico radar com escala de 0 a ${maximo}.`;

  for (let nivel = 1; nivel <= 5; nivel++) {
    const vertices = pontos(nivel / 5).map(p => `${p.x},${p.y}`).join(' ');
    svg.append(criar('polygon', { points: vertices, class: 'radar-grade' }));
  }

  const vertices = pontos(1);
  vertices.forEach((p, i) => {
    svg.append(criar('line', {
      x1: centro.x, y1: centro.y, x2: p.x, y2: p.y, class: 'radar-eixo',
    }));
    const angulo = p.angulo;
    const rotulo = criar('text', {
      x: centro.x + Math.cos(angulo) * (raio + 30),
      y: centro.y + Math.sin(angulo) * (raio + 30) + 4,
      'text-anchor': Math.cos(angulo) > .25 ? 'start' : Math.cos(angulo) < -.25 ? 'end' : 'middle',
      class: 'radar-rotulo',
    });
    rotulo.textContent = compacto ? String(i + 1) : itens[i].nome;
    svg.append(rotulo);
  });

  const valores = pontos(1).map((p, i) => {
    const proporcao = itens[i].valor / maximo;
    return {
      x: centro.x + Math.cos(p.angulo) * raio * proporcao,
      y: centro.y + Math.sin(p.angulo) * raio * proporcao,
    };
  });
  svg.append(criar('polygon', {
    points: valores.map(p => `${p.x},${p.y}`).join(' '),
    class: 'radar-forma',
  }));
  valores.forEach((p, i) => {
    const ponto = criar('circle', { cx: p.x, cy: p.y, r: 4, class: 'radar-ponto' });
    ponto.append(criar('title'));
    ponto.firstChild.textContent = `${itens[i].nome}: ${itens[i].valor} de ${maximo}`;
    svg.append(ponto);
  });

  if (compacto) {
    const legenda = document.createElement('ol');
    legenda.className = 'radar-legenda';
    legenda.setAttribute('aria-label', 'Legenda dos eixos do gráfico');
    itens.forEach((item, i) => {
      const entrada = document.createElement('li');
      entrada.textContent = `${item.nome} · ${item.categoria}`;
      legenda.append(entrada);
    });
    container.replaceChildren(svg, legenda);
  } else {
    container.replaceChildren(svg);
  }
}

function atualizarGraficos() {
  desenharRadar($('#graficoAtributos'), CONFIG.atributos.map(a => ({
    nome: a.nome, valor: S.atributos[a.id],
  })), CONFIG.attrMax, 'Radar de atributos');

  const selecionada = $('#categoriaRadar').value;
  const categorias = selecionada === 'todas'
    ? CONFIG.categorias
    : [CONFIG.categorias.find(c => c.nome === selecionada) || CONFIG.categorias[0]];
  const pericias = categorias.flatMap(c => c.pericias.map(p => ({
    nome: p.nome, categoria: c.nome, valor: S.pericias[p.id],
  })));
  desenharRadar(
    $('#graficoPericias'),
    pericias,
    CONFIG.periciaMax,
    selecionada === 'todas' ? 'Radar de todas as perícias' : `Radar de perícias — ${categorias[0].nome}`,
    selecionada === 'todas',
  );
}

function atualizar(forcar = false) {
  document.querySelectorAll('[data-info]').forEach(i => setVal(i, S.info[i.dataset.info], forcar));
  document.querySelectorAll('[data-attr]').forEach(i => { i.max = attrMax(); setVal(i, S.atributos[i.dataset.attr], forcar); });
  document.querySelectorAll('[data-per]').forEach(i => {
    const p = PERICIAS[i.dataset.per], v = S.pericias[p.id];
    setVal(i, v, forcar);
    $(`[data-at="${p.id}"]`).textContent = `${ATTR_NOME[p.attr]} · ${CONFIG.niveis[v]}`;
  });
  $('#totalAttr').textContent = Regras.soma(S.atributos);
  $('#totalPer').textContent = Regras.soma(S.pericias);
  $('#criacao').checked = S.criacao;
  RECURSOS.forEach(r => {
    const box = $(`[data-rec="${r.id}"]`), max = S.recursos[r.id + 'Max'], cur = S.recursos[r.id];
    $('[data-max]', box).textContent = max;
    setVal($('[data-cur]', box), cur, forcar);
    $('.barra i', box).style.width = (max ? (cur / max) * 100 : 0) + '%';
  });
  atualizarGraficos();
}

function renderSkills() {
  const box = $('#skills'); box.replaceChildren();
  if (!S.skills.length) return box.append(el('p', { className: 'vazio', textContent: 'Nenhuma skill cadastrada. Preencha o formulário acima para adicionar a primeira.' }));
  S.skills.forEach(k => box.append(el('div', { className: 'card' },
    el('h3', { textContent: k.nome }),
    k.custo != null ? el('span', { className: 'custo', textContent: `Custo: ${k.custo} de mana` }) : '',
    el('p', { textContent: k.descricao }),
    el('button', { type: 'button', textContent: 'Editar', onclick: () => editarSkill(k.id) }), ' ',
    el('button', { type: 'button', textContent: 'Excluir', onclick: () => excluirSkill(k.id) }))));
}

function mudou() {
  ajustarRecursos(S);
  if (!Armazenamento.salvar(S)) aviso('Não foi possível salvar no navegador. Exporte a ficha para não perder os dados.');
  atualizar();
}

/* ---- rolagem ---- */
function rolar(id) {
  const p = PERICIAS[id], val = S.pericias[id];
  if (val < 1) return aviso(`${p.nome} está em 0. Sem treino, não é possível fazer esse teste.`);
  ultimaPericia = id;
  const a = S.atributos[p.attr], d = Regras.d20(), total = d + a + val;
  const dlg = $('#rolagem'), dado = $('#rolDado');
  dlg.classList.remove('pronto');
  $('#rolTitulo').textContent = `Teste de ${p.nome}`;
  $('#rolFormula').textContent = '';
  $('#rolTotal').textContent = '';
  if (!dlg.open) dlg.showModal();
  const fim = () => {
    dado.textContent = d;
    $('#rolFormula').textContent = `1d20 (${d}) + ${ATTR_NOME[p.attr]} (${a}) + ${p.nome} (${val}) = ${total}`;
    $('#rolTotal').textContent = total;
    dlg.classList.add('pronto');
  };
  clearInterval(tDado);
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return fim();
  let n = 0;
  tDado = setInterval(() => { dado.textContent = Regras.d20(); if (++n > 9) { clearInterval(tDado); fim(); } }, 50);
}

/* ---- skills ---- */
function fecharEdicao() {
  editando = null; $('#skillForm').reset();
  $('#skillSalvar').textContent = 'Adicionar skill'; $('#skillCancelar').hidden = true;
}
function editarSkill(id) {
  const k = S.skills.find(x => x.id === id), f = $('#skillForm');
  editando = id; f.nome.value = k.nome; f.custo.value = k.custo ?? ''; f.descricao.value = k.descricao;
  $('#skillSalvar').textContent = 'Salvar alterações'; $('#skillCancelar').hidden = false; f.nome.focus();
}
function excluirSkill(id) {
  const k = S.skills.find(x => x.id === id);
  if (!confirm(`Excluir a skill "${k.nome}"?`)) return;
  S.skills = S.skills.filter(x => x.id !== id);
  if (editando === id) fecharEdicao();
  mudou(); renderSkills();
}

/* ---- eventos ---- */
document.addEventListener('input', e => {
  const t = e.target, n = parseInt(t.value, 10);
  if (t.dataset.info !== undefined) S.info[t.dataset.info] = t.dataset.info === 'nivel' ? limitar(n || 1, 1, 99) : t.value;
  else if (t.dataset.attr) S.atributos[t.dataset.attr] = limitar(n || 0, 0, attrMax());
  else if (t.dataset.per) S.pericias[t.dataset.per] = limitar(n || 0, 0, CONFIG.periciaMax);
  else if (t.dataset.cur) S.recursos[t.dataset.cur] = limitar(n || 0, 0, S.recursos[t.dataset.cur + 'Max']);
  else return;
  mudou();
});
document.addEventListener('change', e => { if (e.target.matches('input[type=number]')) atualizar(true); });
document.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.roll) rolar(b.dataset.roll);
  else if (b.dataset.d) {
    const id = b.closest('.rec').dataset.rec;
    S.recursos[id] = limitar(S.recursos[id] + Number(b.dataset.d), 0, S.recursos[id + 'Max']);
    mudou();
  }
});
$('#criacao').addEventListener('change', e => {
  if (e.target.checked && Object.values(S.atributos).some(v => v > CONFIG.attrMaxCriacao)) {
    e.target.checked = false; return aviso(`Há atributos acima de ${CONFIG.attrMaxCriacao}. Reduza-os antes de ativar o modo criação.`);
  }
  S.criacao = e.target.checked; mudou(); atualizar(true);
});
$('#skillForm').addEventListener('submit', e => {
  e.preventDefault();
  const f = e.target, nome = f.nome.value.trim(), c = f.custo.value.trim();
  if (!nome) return aviso('Dê um nome à skill.');
  let custo = null;
  if (c !== '') { custo = Number(c); if (!Number.isInteger(custo) || custo < 0) return aviso('O custo de mana deve ser um inteiro, 0 ou maior.'); }
  const dados = { nome, descricao: f.descricao.value.trim(), custo };
  if (editando) Object.assign(S.skills.find(k => k.id === editando), dados);
  else S.skills.push({ id: novoId(), ...dados });
  fecharEdicao(); mudou(); renderSkills();
});
$('#skillCancelar').onclick = fecharEdicao;
$('#rolDeNovo').onclick = () => ultimaPericia && rolar(ultimaPericia);
$('#rolFechar').onclick = () => $('#rolagem').close();
function selecionarAba(ativa) {
  const ficha = ativa === 'ficha';
  $('#fichaView').hidden = !ficha;
  $('#radarView').hidden = ficha;
  $('#abaFicha').setAttribute('aria-selected', String(ficha));
  $('#abaRadar').setAttribute('aria-selected', String(!ficha));
  $('#abaFicha').tabIndex = ficha ? 0 : -1;
  $('#abaRadar').tabIndex = ficha ? -1 : 0;
  if (!ficha) atualizarGraficos();
}
$('#abaFicha').addEventListener('click', () => selecionarAba('ficha'));
$('#abaRadar').addEventListener('click', () => selecionarAba('radar'));
document.querySelector('[role=tablist]').addEventListener('keydown', e => {
  if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
  e.preventDefault();
  const proxima = e.target.id === 'abaFicha' ? 'radar' : 'ficha';
  selecionarAba(proxima);
  $(`#aba${proxima === 'ficha' ? 'Ficha' : 'Radar'}`).focus();
});
$('#categoriaRadar').addEventListener('change', atualizarGraficos);
$('#paleta').addEventListener('change', e => aplicarTema(e.target.value));
$('#alternarTema').addEventListener('click', () => {
  const atual = $('#paleta').value;
  const modoAtual = TEMAS[atual], outroModo = modoAtual === 'claro' ? 'escuro' : 'claro';
  const indice = PALETAS[modoAtual].indexOf(atual);
  aplicarTema(PALETAS[outroModo][indice]);
});

$('#exportar').onclick = () => {
  const nome = (S.info.nome || '').trim().replace(/[\\/:*?"<>|]+/g, '').replace(/\s+/g, '-') || 'ficha-foldan';
  const a = el('a', { href: URL.createObjectURL(new Blob([CSV.gerar(S)], { type: 'text/csv;charset=utf-8' })), download: nome + '.csv' });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  aviso(`Ficha exportada como ${nome}.csv.`);
};
$('#importar').onclick = () => $('#arquivo').click();
$('#arquivo').addEventListener('change', async e => {
  const arq = e.target.files[0]; e.target.value = '';
  if (!arq) return;
  try {
    const nova = CSV.paraFicha(await arq.text()); // valida tudo antes de tocar na ficha atual
    if (!confirm(`Substituir a ficha atual${S.info.nome ? ' de "' + S.info.nome + '"' : ''} pela ficha importada${nova.info.nome ? ' de "' + nova.info.nome + '"' : ''}?`)) return;
    S = nova; fecharEdicao(); mudou(); atualizar(true); renderSkills();
    aviso('Ficha importada.');
  } catch (err) {
    aviso('Importação cancelada, sua ficha atual não foi alterada. ' + err.message);
  }
});

/* ---- início ---- */
montar();
let temaSalvo = null;
try { temaSalvo = localStorage.getItem('foldan.tema'); } catch (_) { /* preferência opcional */ }
aplicarTema(TEMAS[temaSalvo] ? temaSalvo : 'escuro-floresta', false);
const salva = Armazenamento.carregar();
if (salva?.erro) aviso('Os dados salvos estavam corrompidos. Uma cópia foi guardada e a ficha foi reiniciada.');
else if (salva) S = salva;
ajustarRecursos(S);
atualizar(true); renderSkills();
