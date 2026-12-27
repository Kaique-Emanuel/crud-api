const COR_PAGAMENTO = {
    'Pix': '#199e70',
    'Dinheiro': '#3987e5',
    'Cartão de débito': '#c98500',
    'Cartão de crédito': '#9085e9'
};

document.addEventListener('DOMContentLoaded', carregarGraficos);

async function carregarGraficos() {
    try {
        const resposta = await fetch(VENDAS_URL);
        if (!resposta.ok) throw new Error(`Erro ${resposta.status}`);
        const vendas = await resposta.json();

        Chart.defaults.color = '#aaa';       // cor dos textos
        Chart.defaults.borderColor = '#333'; // cor das linhas

        graficoPorDia(vendas);
        graficoProdutos(vendas);
        graficoPagamentos(vendas);
    } catch (erro) {
        console.error('Erro nos gráficos:', erro);
    }
}

// soma um valor por grupo. Ex.: { Pix: 100, Dinheiro: 50 }
function somarPor(vendas, chave, valor) {
    const totais = {};
    vendas.forEach(venda => {
        const nome = chave(venda);
        totais[nome] = (totais[nome] || 0) + valor(venda);
    });
    return totais;
}

function graficoPorDia(vendas) {
    const totais = somarPor(vendas,
        v => v.dataHora.slice(0, 10), // "2026-12-24"
        v => v.valorTotal);
    const dias = Object.keys(totais).sort().slice(-7); // últimos 7 dias com venda
    const rotulos = dias.map(d => d.split('-').reverse().slice(0, 2).join('/'));

    desenharBarras('grafico-dia', rotulos, dias.map(d => totais[d]), 'x');
}

function graficoProdutos(vendas) {
    const totais = somarPor(vendas, v => v.produtoNome, v => v.valorTotal);
    const top5 = Object.entries(totais)
        .sort((a, b) => b[1] - a[1]) // maior primeiro
        .slice(0, 5);

    desenharBarras('grafico-produtos',
        top5.map(item => item[0]),
        top5.map(item => item[1]),
        'y');
}

// eixo 'x' = barras em pé; eixo 'y' = barras deitadas
function desenharBarras(id, rotulos, valores, eixo) {
    const eixoValor = eixo === 'x' ? 'y' : 'x';

    new Chart(document.getElementById(id), {
        type: 'bar',
        data: {
            labels: rotulos,
            datasets: [{
                data: valores,
                backgroundColor: '#199e70',
                borderRadius: 4,
                maxBarThickness: 40
            }]
        },
        options: {
            indexAxis: eixo,
            maintainAspectRatio: false,
            plugins: {
                legend: { display: false },
                tooltip: {
                    callbacks: { label: item => formatarMoeda(item.raw) }
                }
            },
            scales: {
                [eixoValor]: {
                    beginAtZero: true,
                    ticks: { maxTicksLimit: 5, callback: valor => formatarMoeda(valor) }
                }
            }
        }
    });
}

function graficoPagamentos(vendas) {
    // uma compra com vários itens conta uma vez só
    const compras = [...new Map(vendas.map(v => [v.codigoVenda || v.id, v])).values()];
    const totais = somarPor(compras, v => v.formaPagamento, () => 1);
    const nomes = Object.keys(totais);

    new Chart(document.getElementById('grafico-pagamento'), {
        type: 'doughnut',
        data: {
            labels: nomes.map(n => `${n} (${totais[n]})`),
            datasets: [{
                data: nomes.map(n => totais[n]),
                backgroundColor: nomes.map(n => COR_PAGAMENTO[n] || '#888'),
                borderColor: '#252525',
                borderWidth: 2
            }]
        },
        options: {
            maintainAspectRatio: false,
            plugins: { legend: { position: 'bottom' } }
        }
    });
}