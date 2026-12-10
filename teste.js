// Autoteste do parser e do PDF: node teste.js
const assert = require('node:assert');
global.window = global;
global.pdfMake = require('./vendor/pdfmake.min.js');
require('./vendor/Helvetica.js');
require('./logo.js');
const R = require('./relatorio.js');

const doc = R.parse(`## RELATÓRIO DE AVALIAÇÃO FONOAUDIOLÓGICA\r
**Paciente:** Ana Exemplo\tde Souza
Data de nascimento: 15/03/2019

1. Histórico clínico
A paciente apresenta trocas na fala, observa-se melhora e/ou estabilidade. 🙂
Entre os avanços observados, destacam-se:
· Item colado do Word
- Item com hífen
Considerações finais: A intervenção tem como objetivo favorecer a recuperação das habilidades de memória e a autonomia.
________________________________________
Fonoaudióloga Cris França
CRFª 10200`);

assert.strictEqual(doc.titulo, 'RELATÓRIO DE AVALIAÇÃO FONOAUDIOLÓGICA');
assert.deepStrictEqual(doc.blocos.map((b) => b.tipo), ['campo', 'campo', 'secao', 'par', 'par', 'item', 'item', 'par']);
assert.deepStrictEqual([doc.blocos[0].rotulo, doc.blocos[0].texto], ['Paciente', 'Ana Exemplo de Souza']);
assert.strictEqual(doc.blocos[7].rotulo, 'Considerações finais');
assert.ok(!doc.blocos[3].texto.includes('🙂'), 'emoji fora da Helvetica é removido');
assert.strictEqual(R.nomeArquivo(doc), 'Relatorio Avaliacao - Ana Exemplo de Souza.pdf');
assert.deepStrictEqual(R.inline(doc.blocos[3]).filter((s) => s.noWrap).map((s) => s.text), ['observa-se', 'e/ou']);

pdfMake.setUrlAccessPolicy(() => false);
pdfMake
  .createPdf(R.docDefinition(doc, { localData: true }, global.LOGO))
  .getBuffer()
  .then((buf) => {
    assert.ok(buf.length > 50000 && buf.subarray(0, 5).toString() === '%PDF-');
    console.log('ok');
  });
