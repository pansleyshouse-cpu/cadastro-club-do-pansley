// Roda o script real da página com navegador e envio falsos. Dados inventados. Uso: node --test "testes/*.mjs"
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8')
const script = html.split('<script>').at(-1).split('</script>')[0]
const REF = 'ABC23456'
const LINK = `https://wa.me/5512997226890?text=${encodeURIComponent(`Quero meu código VIP do Clube do Pansley — ref ${REF}`)}`
const CUPOM = { ok: true, codigo: 'PAN-000111', validade: '03/01/2027' }
const PREENCHIDO = { nome: 'Pessoa Inventada', ddd: '12', telefone: '90000-0000', email: 'pessoa@exemplo.test', nascimento: '10/05/1990', origem: 'google', bairro: 'Centro', musica: 'mpb', filhos: 'nao' }

function abrir({ resposta = CUPOM, status = 200, ...digitado } = {}) {
  const campos = {}, envios = [], console_ = []
  const campo = (id) => (campos[id] ??= {
    value: '', textContent: '', innerHTML: '', href: '', style: {}, classes: new Set(), ouvintes: {}, focus() { this.focado = true }, scrollIntoView() { this.rolou = true },
    addEventListener(tipo, f) { this.ouvintes[tipo] = f },
    classList: {
      add: (c) => campos[id].classes.add(c),
      remove: (c) => campos[id].classes.delete(c),
      toggle: (c, liga) => (liga ? campos[id].classes.add(c) : campos[id].classes.delete(c)),
    },
  })
  for (const [id, v] of Object.entries({ ...PREENCHIDO, ...digitado })) campo(id).value = v
  const enviar = async (_url, req) => { envios.push(JSON.parse(req.body)); return { ok: status === 200, status, json: async () => resposta } }
  const log = (...a) => console_.push(JSON.stringify(a))
  const submitForm = new Function('document', 'fetch', 'console', `${script}\nreturn submitForm`)(
    { getElementById: campo }, enviar, { log, error: log })
  return {
    campo, envios, console_,
    enviar: () => submitForm({ preventDefault() {} }),
    aviso: (id) => (campo(id).classes.has('show') ? campo(id).textContent : ''),
    visivel: (id) => campo(id).style.display !== 'none' && !!campo(id).style.display,
  }
}
/** Envia e confirma o telefone. */
async function cadastrar(opcoes) {
  const p = abrir(opcoes)
  await p.enviar()
  await p.campo('telefoneCerto').ouvintes.click()
  return p
}

test('com o link do WhatsApp: botão com a mensagem do Felipe e a ref; o código não aparece', async () => {
  const p = await cadastrar({ resposta: { ...CUPOM, wa_link: LINK } })
  const url = new URL(p.campo('cupomWhatsappBtn').href)
  assert.equal(url.origin + url.pathname, 'https://wa.me/5512997226890')
  const texto = url.searchParams.get('text')
  assert.match(texto, /^Quero receber o meu cupom/)
  // A mesma leitura que o servidor faz da mensagem.
  assert.equal(texto.toUpperCase().match(/REF[\s:]*([A-Z2-9]{8})/)[1], REF)
  assert.equal(p.visivel('telaWhatsapp'), true)
  assert.equal(p.visivel('telaCodigo'), false)
  assert.equal(p.visivel('successScreen'), true)
  assert.equal(p.campo('heroTexto').style.display, 'none') // já cadastrou: sem "faça seu cadastro"
  assert.equal(p.campo('successScreen').rolou, true)
  assert.equal(p.campo('cupomCodigo').textContent, '')
})

test('a frase do garçom só aparece depois do toque no botão; o código nunca', async () => {
  const p = await cadastrar({ resposta: { ...CUPOM, wa_link: LINK } })
  assert.equal(p.visivel('naoChegou'), false, 'primeiro a pessoa manda a mensagem')
  p.campo('cupomWhatsappBtn').ouvintes.click()
  assert.equal(p.visivel('naoChegou'), true)
  assert.equal(p.visivel('telaWhatsapp'), true, 'o botão continua, para tentar de novo')
  assert.equal(p.visivel('telaCodigo'), false)
  assert.equal(p.campo('cupomCodigo').textContent, '')
  assert.match(html, /id="naoChegou"[^>]*style="display:none;[^>]*>Não chegou\? Diga seu nome ao garçom: ele confirma a validade do seu cupom\.</)
})

const ruins = {
  'sem link': undefined,
  'link nulo (número não configurado)': null,
  'outro site': `https://exemplo.test/5512997226890?text=ref%20${REF}`,
  'sem https': `http://wa.me/5512997226890?text=ref%20${REF}`,
  'outro número': `https://wa.me/5511900000000?text=ref%20${REF}`,
  'site parecido': `https://wa.me@exemplo.test/5512997226890?text=ref%20${REF}`,
  'sem referência': 'https://wa.me/5512997226890?text=oi',
  'não é link': 'javascript:alert(1)',
  'não é texto': { a: 1 },
}
for (const [nome, wa_link] of Object.entries(ruins)) {
  test(`${nome}: mostra o código como hoje`, async () => {
    const p = await cadastrar({ resposta: { ...CUPOM, wa_link } })
    assert.equal(p.visivel('telaWhatsapp'), false)
    assert.equal(p.visivel('telaCodigo'), true)
    assert.equal(p.campo('cupomCodigo').textContent, 'PAN-000111')
    assert.equal(p.visivel('cupomBox'), true)
    assert.match(p.campo('cupomValidade').textContent, /03\/01\/2027/)
  })
}

test('sem link e sem código: manda falar com o garçom', async () => {
  const p = await cadastrar({ resposta: {} })
  assert.equal(p.visivel('telaCodigo'), true)
  assert.equal(p.visivel('cupomBox'), false)
})

test('antes de enviar mostra o número e pergunta; corrigir não envia', async () => {
  const p = abrir()
  await p.enviar()
  assert.equal(p.envios.length, 0)
  assert.equal(p.visivel('confirmaTelefone'), true)
  assert.equal(p.campo('telefoneDigitado').textContent, '(12) 90000-0000')
  p.campo('telefoneErrado').ouvintes.click()
  assert.equal(p.visivel('confirmaTelefone'), false)
  assert.equal(p.campo('telefone').focado, true)
  assert.equal(p.envios.length, 0)
})

test('confirmou: envia uma vez, com os mesmos campos de hoje', async () => {
  const p = await cadastrar()
  assert.equal(p.envios.length, 1)
  assert.deepEqual(Object.keys(p.envios[0]).sort(), ['bairro', 'cadastrado_em', 'codigo', 'ddd', 'email', 'faixa_etaria_filhos', 'hora_cadastro', 'musica_favorita', 'nascimento', 'nome', 'origem', 'telefone', 'tem_filhos'])
  assert.equal(p.envios[0].telefone, '90000-0000')
  assert.equal(p.envios[0].nascimento, '1990-05-10')
})

test('mudou o número depois da pergunta: a pergunta some e volta com o número novo', async () => {
  const p = abrir()
  await p.enviar()
  p.campo('telefone').value = '911112222'
  p.campo('telefone').ouvintes.input.call(p.campo('telefone'))
  assert.equal(p.visivel('confirmaTelefone'), false)
  await p.enviar()
  assert.equal(p.campo('telefoneDigitado').textContent, '(12) 91111-2222')
  assert.equal(p.envios.length, 0)
})

test('bairro só com espaço não passa; com texto, vai sem as pontas', async () => {
  const p = abrir({ bairro: '   ' })
  await p.enviar()
  assert.notEqual(p.aviso('bairroErro'), '')
  assert.equal(p.visivel('confirmaTelefone'), false)
  assert.equal(p.envios.length, 0)
  assert.equal((await cadastrar({ bairro: '  Centro ' })).envios[0].bairro, 'Centro')
})

for (const telefone of ['9000-000', '30000-0000', '']) test(`telefone "${telefone}" não passa`, async () => {
  const p = abrir({ telefone })
  await p.enviar()
  assert.notEqual(p.aviso('telefoneErro'), '')
  assert.equal(p.envios.length, 0)
})

test('servidor falhou: sem tela de sucesso, com aviso e botão de volta', async () => {
  const p = await cadastrar({ status: 500 })
  assert.equal(p.visivel('successScreen'), false)
  assert.equal(p.campo('formError').classes.has('show'), true)
  assert.equal(p.campo('submitBtn').disabled, false)
})

test('nenhum dado do cliente vai para o console', async () => {
  const p = await cadastrar()
  assert.doesNotMatch(p.console_.join(), /Inventada|90000|exemplo\.test|1990|PAN-/)
})

test('a tela final fala do prazo de 7 dias uma vez só em cada caso', () => {
  const tela = html.slice(html.indexOf('id="successScreen"'), html.indexOf('<!-- /page -->'))
  assert.equal(tela.match(/7 dias/g).length, 1)
})
