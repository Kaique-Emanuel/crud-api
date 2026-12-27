// caixa: aba "Vender" da página de produtos
(() => {
let produtos = [];
const carrinho = new Map(); // id do produto -> quantidade
let forma = '';
let enviando = false;

const $ = id => document.getElementById(id);
// contas em centavos, para não dar erro de arredondamento
const centavos = valor => Math.round(Number(valor || 0) * 100);
const reais = c => formatarMoeda(c / 100);
const buscarProduto = id => produtos.find(p => p.id === id);

// cria elemento usando textContent, que não interpreta HTML (evita XSS)
function el(tag, classe, texto) {
    const elemento = document.createElement(tag);
    if (classe) elemento.className = classe;
    if (texto !== undefined) elemento.textContent = texto;
    return elemento;
}

function botao(texto, acao, rotulo) {
    const b = el('button', '', texto);
    b.type = 'button';
    b.onclick = acao;
    if (rotulo) b.setAttribute('aria-label', rotulo);
    return b;
}

function totalCentavos() {
    let total = 0;
    carrinho.forEach((qtd, id) => total += centavos(buscarProduto(id).valor) * qtd);
    return total;
}

async function carregar() {
    try {
        const resposta = await fetch(API_URL);
        if (!resposta.ok) throw new Error();
        produtos = await resposta.json();
        // ajusta o carrinho se o estoque mudou
        carrinho.forEach((qtd, id) => {
            const p = buscarProduto(id);
            if (!p || p.quantidade <= 0) carrinho.delete(id);
            else if (qtd > p.quantidade) carrinho.set(id, p.quantidade);
        });
    } catch {
        $('aviso').textContent = 'Não foi possível carregar os produtos.';
    }
    desenharProdutos();
    desenharCarrinho();
}

// procura por nome ou id (ex.: "3" ou "#3"); o id exato vem primeiro
function filtrados() {
    const termo = $('busca').value.trim().toLowerCase();
    const ehId = p => String(p.id) === termo.replace('#', '');
    return produtos
        .filter(p => ehId(p) || (p.nome || '').toLowerCase().includes(termo))
        .sort((a, b) => ehId(b) - ehId(a));
}

function desenharProdutos() {
    const grade = $('produtos');
    grade.replaceChildren();

    filtrados().forEach(p => {
        const restante = (p.quantidade || 0) - (carrinho.get(p.id) || 0);
        const card = botao('', () => definirQuantidade(p.id, (carrinho.get(p.id) || 0) + 1));
        card.className = 'produto';
        card.disabled = restante <= 0;
        card.append(
            el('span', 'letra', (p.nome || '?').charAt(0).toUpperCase()),
            el('span', 'nome', p.nome),
            el('small', '', `#${p.id}`),
            el('strong', '', formatarMoeda(p.valor)),
            el('small', '', restante > 0 ? `${restante} disponíveis` : 'Sem estoque'));
        grade.append(card);
    });

    if (!grade.children.length) grade.append(el('p', 'text-secondary', 'Nenhum produto encontrado.'));
}

function definirQuantidade(id, quantidade) {
    const produto = buscarProduto(id);
    if (!produto) return;
    const qtd = Math.min(Math.floor(quantidade) || 0, produto.quantidade || 0);
    if (qtd > 0) carrinho.set(id, qtd);
    else carrinho.delete(id);
    $('aviso').textContent = quantidade > qtd && qtd > 0 ? `Só há ${qtd} em estoque.` : '';
    desenharProdutos();
    desenharCarrinho();
}

function desenharCarrinho() {
    const lista = $('itens');
    lista.replaceChildren();
    let unidades = 0;

    carrinho.forEach((qtd, id) => {
        const p = buscarProduto(id);
        unidades += qtd;

        const nome = el('div', '', p.nome);
        nome.append(el('small', '', `${formatarMoeda(p.valor)} cada`));

        const campo = el('input');
        campo.value = qtd;
        campo.inputMode = 'numeric';
        campo.setAttribute('aria-label', `Quantidade de ${p.nome}`);
        campo.onchange = () => definirQuantidade(id, Number(campo.value));

        const mais = botao('+', () => definirQuantidade(id, qtd + 1), 'Aumentar');
        mais.disabled = qtd >= p.quantidade;
        const passo = el('div', 'passo');
        passo.append(botao('−', () => definirQuantidade(id, qtd - 1), 'Diminuir'), campo, mais);

        const fim = el('div', 'fim');
        fim.append(el('div', '', reais(centavos(p.valor) * qtd)),
                   botao('remover', () => definirQuantidade(id, 0)));

        const li = el('li');
        li.append(nome, passo, fim);
        lista.append(li);
    });

    if (!carrinho.size) lista.append(el('li', 'vazio', 'Carrinho vazio'));
    $('qtd-itens').textContent = unidades ? `(${unidades} ${unidades === 1 ? 'item' : 'itens'})` : '';
    $('total').textContent = reais(totalCentavos());
    desenharAtalhos();
    atualizarPagamento();
}

// botões de valor rápido para pagamento em dinheiro
function desenharAtalhos() {
    const total = totalCentavos();
    const area = $('atalhos');
    area.replaceChildren();
    if (!total) return;

    const notas = [1000, 2000, 5000, 10000, 20000].filter(n => n > total).slice(0, 3);
    [total, ...notas].forEach((valor, i) => {
        area.append(botao(i === 0 ? 'Exato' : reais(valor), () => {
            $('recebido').value = (valor / 100).toFixed(2);
            atualizarPagamento();
        }));
    });
}

function atualizarPagamento() {
    const total = totalCentavos();
    const dinheiro = forma === 'Dinheiro';
    const troco = centavos($('recebido').value) - total;

    $('area-dinheiro').hidden = !dinheiro;
    $('troco-rotulo').textContent = troco < 0 ? 'Falta' : 'Troco';
    $('troco').textContent = reais(Math.abs(troco));
    $('troco').parentElement.classList.toggle('falta', troco < 0);
    $('finalizar').disabled = enviando || !carrinho.size || !forma || (dinheiro && troco < 0);
}

function escolherForma(nova) {
    forma = nova;
    document.querySelectorAll('.pagamentos button').forEach(b => {
        b.classList.toggle('ativo', b.dataset.forma === forma);
        b.setAttribute('aria-pressed', b.dataset.forma === forma);
    });
    atualizarPagamento();
}

async function finalizar() {
    enviando = true; // impede clique duplo
    atualizarPagamento();
    $('aviso').textContent = '';

    try {
        const resposta = await fetch('/caixa/finalizar', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                itens: [...carrinho].map(([produtoId, quantidade]) => ({ produtoId, quantidade })),
                formaPagamento: forma,
                valorRecebido: forma === 'Dinheiro' ? Number($('recebido').value) : null
            })
        });
        const dados = await resposta.json();
        if (!resposta.ok) throw new Error(dados.mensagem || 'Não foi possível finalizar a venda.');

        mostrarRecibo(dados);
        limpar();
        carregarProdutos(); // atualiza a tabela da aba de estoque
    } catch (erro) {
        $('aviso').textContent = erro.message;
    }

    enviando = false;
    await carregarMantendoAviso();
}

async function carregarMantendoAviso() {
    const aviso = $('aviso').textContent;
    await carregar();
    if (aviso) $('aviso').textContent = aviso;
}

function mostrarRecibo(r) {
    $('recibo-info').textContent =
        `Venda nº ${r.codigo}\n${new Date(r.dataHora).toLocaleString('pt-BR')}\nVendedor: ${r.vendedor}`;

    $('recibo-itens').replaceChildren(...r.itens.map(item => {
        const tr = el('tr');
        tr.append(el('td', '', `${item.quantidade}x ${item.nome}`), el('td', '', formatarMoeda(item.subtotal)));
        return tr;
    }));

    const linhas = [['TOTAL', formatarMoeda(r.total)], ['Pagamento', r.formaPagamento]];
    if (r.formaPagamento === 'Dinheiro') {
        linhas.push(['Recebido', formatarMoeda(r.valorRecebido)], ['Troco', formatarMoeda(r.troco)]);
    }
    $('recibo-totais').replaceChildren(...linhas.flatMap(([a, b]) => [el('dt', '', a), el('dd', '', b)]));

    $('recibo').hidden = false;
    $('nova').focus();
}

function limpar() {
    carrinho.clear();
    $('recebido').value = '';
    $('busca').value = '';
    $('aviso').textContent = '';
    escolherForma('');
    desenharProdutos();
    desenharCarrinho();
}

function mostrarAba(nome) {
    document.querySelectorAll('.abas button').forEach(b => b.classList.toggle('ativa', b.dataset.aba === nome));
    $('aba-vender').hidden = nome !== 'vender';
    $('aba-estoque').hidden = nome !== 'estoque';
    // recarrega para pegar produtos cadastrados ou alterados na aba de estoque
    if (nome === 'vender') carregar();
}

// usado pelo botão de carrinho da tabela
window.adicionarAoCaixa = async id => {
    mostrarAba('vender');
    await carregar();
    definirQuantidade(id, (carrinho.get(id) || 0) + 1);
};

document.addEventListener('DOMContentLoaded', () => {
    document.querySelectorAll('.abas button').forEach(b => b.onclick = () => mostrarAba(b.dataset.aba));
    $('busca').oninput = desenharProdutos;
    $('busca').onkeydown = evento => {
        if (evento.key !== 'Enter') return;
        const primeiro = filtrados().find(p => (p.quantidade || 0) > (carrinho.get(p.id) || 0));
        if (!primeiro) return;
        definirQuantidade(primeiro.id, (carrinho.get(primeiro.id) || 0) + 1);
        $('busca').value = '';
        desenharProdutos();
    };
    $('limpar').onclick = limpar;
    $('recebido').oninput = atualizarPagamento;
    $('finalizar').onclick = finalizar;
    $('imprimir').onclick = () => window.print();
    $('nova').onclick = () => { $('recibo').hidden = true; $('busca').focus(); };
    document.querySelectorAll('.pagamentos button').forEach(b => b.onclick = () => escolherForma(b.dataset.forma));

    // links "Cadastrar" e "Editar" do menu abrem direto no estoque
    mostrarAba(new URLSearchParams(location.search).has('acao') ? 'estoque' : 'vender');
});
})();
