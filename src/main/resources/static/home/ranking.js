const MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
    'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];

document.addEventListener('DOMContentLoaded', () => {
    const filtroAno = document.getElementById('filtro-ano');
    const filtroMes = document.getElementById('filtro-mes');
    MESES.forEach((nome, i) => filtroMes.add(new Option(nome, i + 1)));
    filtroAno.addEventListener('change', carregarRanking);
    filtroMes.addEventListener('change', carregarRanking);
    carregarRanking();
});

async function carregarRanking() {
    const ano = document.getElementById('filtro-ano').value;
    const mes = document.getElementById('filtro-mes').value;
    const params = new URLSearchParams();
    if (ano) params.set('ano', ano);
    if (mes) params.set('mes', mes);

    try {
        const resposta = await fetch(`${VENDAS_URL}/ranking?${params}`);
        if (!resposta.ok) throw new Error(`Erro ${resposta.status}`);
        const dados = await resposta.json();

        preencherAnos(dados.anos);
        preencherResumo(dados);
        desenharPodio(dados.ranking.slice(0, 3));
        desenharTabela(dados.ranking.filter(l => l.faturamento !== undefined).slice(0, 10));
    } catch (erro) {
        console.error('Erro no ranking:', erro);
    }
}

function preencherAnos(anos) {
    const select = document.getElementById('filtro-ano');
    if (select.options.length > 1) return;
    anos.forEach(ano => select.add(new Option(ano, ano)));
}

function preencherResumo(dados) {
    const top3 = dados.ranking.slice(0, 3);
    const somar = campo => top3.reduce((total, linha) => total + linha[campo], 0);
    const porcento = (parte, total) => `${total ? Math.round(parte / total * 100) : 0}% do total`;

    setText('top3-faturamento', formatarMoeda(somar('faturamento')));
    setText('top3-faturamento-pct', porcento(somar('faturamento'), dados.faturamentoTotal));
    setText('top3-itens', somar('itens'));
    setText('top3-itens-pct', porcento(somar('itens'), dados.itensTotal));
    setText('top3-vendas', somar('vendas'));
    setText('top3-vendas-pct', porcento(somar('vendas'), dados.vendasTotal));
}

function criar(tag, classe, texto) {
    const elemento = document.createElement(tag);
    if (classe) elemento.className = classe;
    if (texto !== undefined) elemento.textContent = texto;
    return elemento;
}

function criarFoto(linha, classe) {
    const img = criar('img', classe);
    img.src = linha.fotoUrl || FOTO_PADRAO;
    img.alt = linha.vendedor;
    return img;
}

function desenharPodio(top3) {
    const podio = document.getElementById('podio');
    podio.replaceChildren();

    [1, 0, 2].forEach(i => {
        const linha = top3[i];
        if (!linha) return;
        const valor = linha.faturamento === undefined ? '—' : formatarMoeda(linha.faturamento);
        const lugar = criar('div', `podio-lugar lugar-${i + 1}`);
        lugar.append(
            criarFoto(linha, 'podio-foto'),
            criar('div', '', valor),
            criar('strong', '', linha.vendedor),
            criar('div', 'podio-bloco', `${i + 1}º`)
        );
        podio.append(lugar);
    });
}

function desenharTabela(resto) {
    const tbody = document.getElementById('ranking-tbody');
    tbody.replaceChildren();

    resto.forEach(linha => {
        const tr = criar('tr');
        const tdFoto = criar('td');
        tdFoto.append(criarFoto(linha));
        tr.append(
            criar('td', '', `${linha.posicao}º`),
            tdFoto,
            criar('td', '', linha.vendedor),
            criar('td', '', formatarMoeda(linha.faturamento))
        );
        tbody.append(tr);
    });
}