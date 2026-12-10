// Transforma o texto colado em blocos e monta o PDF no padrão do timbrado.
// Usado pela página (window.Relatorio) e pelo teste em Node (module.exports).
(function (root) {
  const AZUL = '#1f5fa8';
  const CINZA = '#808080';
  const PROFISSIONAL = 'Fonoaudióloga Cris França';
  const REGISTRO = 'CRFª 10200';
  // Linhas de assinatura que vierem no texto são descartadas: a página sempre adiciona a sua.
  const ASSINATURA = /^(_{3,}|local e data\b|fonoaudi[oó]loga cris|crf|assinatura e carimbo)/i;

  function limpar(texto) {
    return texto
      .normalize('NFC')
      .replace(/\r/g, '')
      .replace(/[ \t]+/g, ' ')
      .replace(/­|\*\*/g, '')
      // shortcut: a Helvetica padrão do PDF só tem os caracteres WinAnsi; emojis e símbolos fora dela somem. Embutir uma fonte se precisar deles.
      .replace(/[^\n\x20-\x7E¡-ÿ–—‘’“”•…€]/g, '');
  }

  function parse(texto) {
    const linhas = limpar(texto)
      .split('\n')
      .map((l) => l.replace(/^#+\s*/, '').trim())
      .filter(Boolean);
    const titulo = linhas.shift() || '';
    const blocos = [];
    for (const l of linhas) {
      if (l.length < 60 && ASSINATURA.test(l)) continue;
      let m;
      if (/^\d{1,2}[.)]\s+\S/.test(l) && l.length <= 90 && !/[.;,]$/.test(l)) {
        blocos.push({ tipo: 'secao', texto: l });
      } else if ((m = l.match(/^(?:[•·▪◦]\s*|[*\-–—]\s+)(.+)/))) {
        blocos.push({ tipo: 'item', texto: m[1] });
      } else if ((m = l.match(/^([^:,.;]{2,45}):\s+(\S.*)$/))) {
        blocos.push({ tipo: m[2].length <= 80 ? 'campo' : 'par', rotulo: m[1], texto: m[2] });
      } else {
        blocos.push({ tipo: 'par', texto: l });
      }
    }
    return { titulo, blocos };
  }

  // O pdfmake quebra no hífen e na barra, e o justificado abre um espaço ali ("observava- se", "e/ ou"); noWrap mantém a palavra inteira.
  function hifens(t) {
    return t.split(/(\S*[^\s\-/][-/][^\s\-/]\S*)/).map((s, i) => (i % 2 ? { text: s, noWrap: true } : s)).filter((s) => s !== '');
  }

  function inline(b) {
    return b.rotulo ? [{ text: b.rotulo + ': ', bold: true }, ...hifens(b.texto)] : hifens(b.texto);
  }

  function docDefinition({ titulo, blocos }, { localData = false } = {}, logo) {
    const content = [{ text: titulo, style: 'titulo' }];
    for (const b of blocos) {
      const ultimo = content[content.length - 1];
      if (b.tipo === 'item') {
        if (!ultimo.ul) content.push({ ul: [], style: 'lista' });
        content[content.length - 1].ul.push({ text: hifens(b.texto), margin: [0, 0, 0, 4] });
      } else if (b.tipo === 'secao') {
        content.push({ text: b.texto, style: 'secao', headlineLevel: 1 });
      } else {
        content.push({ text: inline(b), style: b.tipo });
      }
    }
    content.push({
      unbreakable: true,
      margin: [0, 24, 0, 0],
      stack: [
        localData ? { text: 'Local e data: ______________________________', margin: [0, 0, 0, 36] } : { text: '', margin: [0, 12, 0, 0] },
        { text: '________________________________________', alignment: 'center' },
        { text: PROFISSIONAL, alignment: 'center', margin: [0, 2, 0, 0] },
        { text: REGISTRO, alignment: 'center' },
        localData ? { text: 'Assinatura e carimbo', alignment: 'center', fontSize: 8.5, color: CINZA } : '',
      ],
    });

    // Medidas em pontos tiradas dos relatórios que ela já usa (A4, logo 96x76, réguas a 56,7pt das bordas).
    const regua = (y) => ({ canvas: [{ type: 'line', x1: 56.69, y1: y, x2: 538.58, y2: y, lineWidth: 1, lineColor: AZUL }], absolutePosition: { x: 0, y: 0 } });
    return {
      info: { title: titulo, author: PROFISSIONAL },
      pageSize: 'A4',
      pageMargins: [65, 130, 65, 64],
      images: { logo },
      header: () => [{ image: 'logo', width: 96.38, alignment: 'center', margin: [0, 28.35, 0, 0] }, regua(113.28)],
      footer: (pagina) => [
        regua(796.54),
        {
          margin: [65, 20, 65, 0],
          fontSize: 8.5,
          color: CINZA,
          columns: [
            { width: '*', text: '' },
            { width: 'auto', text: `${PROFISSIONAL}  •  ${REGISTRO}` },
            { width: '*', text: `Página ${pagina}`, alignment: 'right' },
          ],
        },
      ],
      // Título de seção nunca fica sozinho no fim da página.
      pageBreakBefore: (no, q) => no.headlineLevel === 1 && q.getFollowingNodesOnPage().length === 0,
      content,
      defaultStyle: { font: 'Helvetica', fontSize: 11, lineHeight: 1.455 },
      styles: {
        titulo: { fontSize: 14, bold: true, color: AZUL, alignment: 'center', lineHeight: 1.17, margin: [0, 0, 0, 10] },
        secao: { fontSize: 11.5, bold: true, color: AZUL, margin: [0, 4, 0, 0] },
        campo: { margin: [0, 0, 0, 4] },
        par: { alignment: 'justify', margin: [0, 0, 0, 4] },
        lista: { alignment: 'justify', margin: [4, 0, 0, 0] },
      },
    };
  }

  function nomeArquivo({ titulo, blocos }) {
    const tipo = (titulo.match(/relat[óo]rio\s+(?:de\s+)?([^\s]+)/i) || [])[1];
    const paciente = blocos.find((b) => b.tipo === 'campo' && /^(nome|paciente)/i.test(b.rotulo));
    let nome = 'Relatorio';
    if (tipo) nome += ' ' + tipo.charAt(0).toUpperCase() + tipo.slice(1).toLowerCase();
    if (paciente) nome += ' - ' + paciente.texto;
    return nome.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[\\/:*?"<>|]/g, '') + '.pdf';
  }

  const api = { parse, docDefinition, nomeArquivo, inline };
  if (typeof module !== 'undefined') module.exports = api;
  else root.Relatorio = api;
})(this);
