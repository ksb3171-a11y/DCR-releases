/* cmPaste.js — 게시판 「서식 있는 붙여넣기」 변환기 (community_editor_devplan.md §7)
 *
 * Word · 웹페이지 · Google Docs · Excel 에서 복사한 HTML(클립보드 text/html)을 게시판 표식
 * (renderBody 가 아는 일반 텍스트 + 표식)으로 바꾼다. 저장값은 지금처럼 일반 텍스트다 —
 * 이 파일은 HTML 문자열을 **만들지 않는다**(textarea 에 넣을 글자만 만든다).
 *
 * 🚨 안전 — 클립보드 HTML 은 DOMParser 로만 읽는다(스크립트 · 그림을 실행 · 내려받지 않는 비활성 문서).
 *    화면에 붙은 요소의 innerHTML 에 넣지 않는다. 출력은 어차피 renderBody 가 전부 이스케이프한 뒤 정해진 표식만
 *    태그로 바꾸므로, 여기서 무엇을 내보내도 날 HTML 이 되지 않는다(회귀 = check:community-format P군).
 *
 * 노드는 최소 모양만 쓴다 — nodeType(1 요소 · 3 글자 · 8 주석) · nodeName · childNodes · getAttribute · nodeValue.
 * 그래서 검사 하네스가 parse5 트리를 같은 모양으로 감싸 이 파일을 그대로 돌린다.
 */
(function () {
  'use strict'

  // 내용째 버리는 요소
  var SKIP = {
    HEAD: 1, STYLE: 1, SCRIPT: 1, TEMPLATE: 1, NOSCRIPT: 1, TITLE: 1, META: 1, LINK: 1, BASE: 1,
    OBJECT: 1, EMBED: 1, IFRAME: 1, FRAME: 1, SVG: 1, MATH: 1, CANVAS: 1, VIDEO: 1, AUDIO: 1,
    SELECT: 1, INPUT: 1, TEXTAREA: 1, BUTTON: 1, DATALIST: 1, OPTION: 1
  }
  // 블록 경계
  var BLOCK = {
    HTML: 1, BODY: 1, P: 1, DIV: 1, H1: 1, H2: 1, H3: 1, H4: 1, H5: 1, H6: 1, UL: 1, OL: 1, LI: 1, DL: 1, DT: 1, DD: 1,
    BLOCKQUOTE: 1, PRE: 1, TABLE: 1, THEAD: 1, TBODY: 1, TFOOT: 1, TR: 1, TD: 1, TH: 1, CAPTION: 1, HR: 1,
    SECTION: 1, ARTICLE: 1, HEADER: 1, FOOTER: 1, MAIN: 1, NAV: 1, ASIDE: 1, FIGURE: 1, FIGCAPTION: 1,
    ADDRESS: 1, CENTER: 1, FORM: 1, FIELDSET: 1, DETAILS: 1, SUMMARY: 1
  }
  var STRUCT = { h: 1, li: 1, quote: 1, hr: 1, pre: 1, table: 1 }
  var MONO_RE = /consolas|courier|monaco|menlo|monospace|source code|fira code|fira mono|cascadia|jetbrains|d2coding|lucida console/i
  // Word 목록 문단의 글머리(기호 · 번호) — Symbol/Wingdings 글꼴 문자 포함
  var WORD_BULLET_RE = /^\s*(?:([·•▪◦○●■□◆◇►▶➢✓✔\-–—*o§])|(\d{1,3})[.)]|[a-zA-Z][.)]|[ivxlcIVXLC]{1,6}[.)]|\(\d{1,3}\))[\s ]+/

  function name(n) { return String(n.nodeName || '').toUpperCase() }
  function kids(n) { return n.childNodes || [] }
  function attr(n, k) { var v = n.getAttribute ? n.getAttribute(k) : null; return v == null ? '' : String(v) }

  function styleOf(n) {
    var s = attr(n, 'style'), out = {}
    if (!s) return out
    s.split(';').forEach(function (d) {
      var i = d.indexOf(':')
      if (i < 0) return
      var k = d.slice(0, i).trim().toLowerCase()
      if (k) out[k] = d.slice(i + 1).trim().toLowerCase()
    })
    return out
  }

  function hidden(n, st) {
    if (n.getAttribute && n.getAttribute('hidden') != null) return true
    if (/^none\b/.test(st.display || '')) return true
    if (/^hidden\b/.test(st.visibility || '')) return true
    if (/^all\b/.test(st['mso-hide'] || '')) return true
    return false
  }

  // 조상에서 내려온 글자 모양 + 이 요소의 태그 · style
  function flagsFor(n, st, f) {
    var t = name(n)
    var g = { b: f.b, i: f.i, u: f.u, s: f.s, code: f.code, href: f.href }
    if (t === 'B' || t === 'STRONG') g.b = true
    if (t === 'I' || t === 'EM' || t === 'CITE' || t === 'VAR' || t === 'DFN') g.i = true
    if (t === 'U' || t === 'INS') g.u = true
    if (t === 'S' || t === 'STRIKE' || t === 'DEL') g.s = true
    if (t === 'CODE' || t === 'KBD' || t === 'SAMP' || t === 'TT') g.code = true
    var fw = st['font-weight']
    if (fw) {
      if (/^(bold|bolder|[6-9]00)\b/.test(fw)) g.b = true
      else if (/^(normal|lighter|[1-5]00)\b/.test(fw)) g.b = false        // Google Docs 의 <b style="font-weight:normal">
    }
    var fs = st['font-style']
    if (fs) {
      if (/^(italic|oblique)/.test(fs)) g.i = true
      else if (/^normal/.test(fs)) g.i = false
    }
    var td = (st['text-decoration'] || '') + ' ' + (st['text-decoration-line'] || '')
    if (/underline/.test(td)) g.u = true
    if (/line-through/.test(td)) g.s = true
    if (t === 'A') {
      var h = attr(n, 'href').trim()
      // 괄호 · 대괄호는 퍼센트 부호로 — [글](주소) 표식의 경계를 주소가 끊지 못하게
      g.href = /^https?:\/\/[^\s<>"'`]+$/i.test(h) && h.length <= 2000 && !/(?:java|vb)script:|data:/i.test(h)
        ? h.replace(/\(/g, '%28').replace(/\)/g, '%29').replace(/\[/g, '%5B').replace(/\]/g, '%5D') : ''
    }
    return g
  }

  function hasBlockDesc(n) {
    var c = kids(n)
    for (var i = 0; i < c.length; i++) {
      var k = c[i]
      if (k.nodeType !== 1) continue
      var t = name(k)
      if (SKIP[t]) continue
      if (BLOCK[t] || hasBlockDesc(k)) return true
    }
    return false
  }

  function cleanText(s) {
    return String(s == null ? '' : s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f​﻿­]/g, '')
  }

  // ── 인라인 조각 모으기 ────────────────────────────────────────────────────
  //  조각 = { text, b, i, u, s, code, href } · { br: true } · { img: '![..](..)' }
  function collectInline(n, f, segs, ctx) {
    var c = kids(n)
    for (var i = 0; i < c.length; i++) {
      var k = c[i]
      if (k.nodeType === 3) {
        var t = cleanText(k.nodeValue).replace(/\s+/g, ' ')
        if (t) segs.push({ text: t, b: f.b, i: f.i, u: f.u, s: f.s, code: f.code, href: f.href })
        continue
      }
      if (k.nodeType !== 1) continue
      var tag = name(k)
      if (SKIP[tag]) continue
      var st = styleOf(k)
      if (hidden(k, st)) continue
      if (tag === 'BR') { segs.push({ br: true }); continue }
      if (tag === 'IMG') { imgSeg(k, segs, ctx); continue }
      var g = flagsFor(k, st, f)
      var isBlock = BLOCK[tag]
      if (isBlock) segs.push({ br: true })
      collectInline(k, g, segs, ctx)
      if (isBlock) segs.push({ br: true })
    }
  }

  function imgSeg(n, segs, ctx) {
    var src = attr(n, 'src').trim()
    var p = ctx.imagePrefix
    // 우리 게시판 그림 저장소에 있는 그림만 그대로 옮긴다 — renderBody 도 그 주소만 그림으로 그린다
    if (p && src.indexOf(p) === 0 && /^[A-Za-z0-9_\-./]{1,200}$/.test(src.slice(p.length)) && src.indexOf('..') < 0) {
      var alt = cleanText(attr(n, 'alt')).replace(/[\[\]\n\r]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120)
      segs.push({ img: '![' + alt + '](' + src + ')' })
      ctx.marked = true
    } else if (src || attr(n, 'srcset')) {
      ctx.skippedImages++
    }
  }

  function same(a, b) {
    return a && b && !a.br && !b.br && !a.img && !b.img &&
      a.b === b.b && a.i === b.i && a.u === b.u && a.s === b.s && a.code === b.code && a.href === b.href
  }

  function wrapSeg(m, ctx) {
    if (m.img) return m.img
    var t = m.text
    var core = t.trim()
    if (!core) return t ? ' ' : ''
    var lead = /^\s/.test(t) ? ' ' : '', trail = /\s$/.test(t) ? ' ' : ''
    var out = core
    if (m.href) {
      var label = core.replace(/[\[\]]/g, '').slice(0, 200).trim() || m.href
      out = '[' + label + '](' + m.href + ')'
      ctx.marked = true
    } else if (m.code && core.indexOf('`') < 0) {
      out = '`' + core + '`'
      ctx.marked = true
    }
    // 기울임은 {i} — *…* 는 단어 문자에 붙으면(한글 · 영문 사이) 렌더러가 기울임으로 읽지 않는다
    if (m.i) { out = '{i}' + out + '{/i}'; ctx.marked = true }
    if (m.b) { out = '**' + out + '**'; ctx.marked = true }
    if (m.u && !m.href) { out = '{u}' + out + '{/u}'; ctx.marked = true }   // 링크의 밑줄은 링크 모양이 이미 그린다
    if (m.s) { out = '~~' + out + '~~'; ctx.marked = true }
    return lead + out + trail
  }

  // 조각 → 줄 배열(표식은 줄을 넘지 않는다)
  function segLines(segs, ctx) {
    var lines = [], cur = [], i, j
    function flush() {
      var merged = []
      for (i = 0; i < cur.length; i++) {
        var last = merged[merged.length - 1]
        if (same(last, cur[i])) last.text += cur[i].text
        else merged.push(cur[i].img ? cur[i] : { text: cur[i].text, b: cur[i].b, i: cur[i].i, u: cur[i].u, s: cur[i].s, code: cur[i].code, href: cur[i].href })
      }
      var s = ''
      for (j = 0; j < merged.length; j++) s += wrapSeg(merged[j], ctx)
      lines.push(s.replace(/ {2,}/g, ' ').trim())
      cur = []
    }
    for (var k = 0; k < segs.length; k++) {
      if (segs[k].br) flush()
      else cur.push(segs[k])
    }
    flush()
    // 앞뒤 빈 줄을 걷고, 가운데 빈 줄은 하나만
    while (lines.length && !lines[0]) lines.shift()
    while (lines.length && !lines[lines.length - 1]) lines.pop()
    return lines.filter(function (l, x) { return l || lines[x - 1] })
  }
  function segLine(segs, ctx) { return segLines(segs, ctx).filter(Boolean).join(' ') }

  function preText(n) {
    var out = ''
    var c = kids(n)
    for (var i = 0; i < c.length; i++) {
      var k = c[i]
      if (k.nodeType === 3) out += cleanText(k.nodeValue).replace(/ /g, ' ')
      else if (k.nodeType === 1) {
        var t = name(k)
        if (SKIP[t] || hidden(k, styleOf(k))) continue
        if (t === 'BR') out += '\n'
        else {
          var inner = preText(k)
          out += inner
          if (BLOCK[t] && inner && !/\n$/.test(inner)) out += '\n'
        }
      }
    }
    return out
  }

  function alignOf(n, st) {
    var a = (st['text-align'] || attr(n, 'align')).toLowerCase()
    return a === 'center' || a === 'right' ? a : ''
  }

  // ── 블록 ─────────────────────────────────────────────────────────────────
  function cellText(n, f, ctx, noBold) {
    var segs = []
    collectInline(n, f, segs, ctx)
    if (noBold) segs.forEach(function (s) { s.b = false })   // 머리 칸(th)은 렌더러가 굵게 그린다
    return segLine(segs, ctx).replace(/\|/g, '\\|')
  }

  function tableBlock(n, f, ctx, out) {
    var rows = []
    var down = []   // rowspan — 칸 번호별로 아래 행에 남은 빈 칸 수(값이 옆 열 머리 밑으로 밀리지 않게)
    ;(function rowsOf(x) {
      var c = kids(x)
      for (var i = 0; i < c.length; i++) {
        var k = c[i]
        if (k.nodeType !== 1) continue
        var t = name(k)
        if (SKIP[t] || hidden(k, styleOf(k))) continue
        if (t === 'TR') {
          var cells = [], cc = kids(k)
          var fill = function () { while (down[cells.length] > 0) { down[cells.length]--; cells.push('') } }
          for (var j = 0; j < cc.length; j++) {
            var d = cc[j]
            if (d.nodeType !== 1) continue
            var dt = name(d)
            if ((dt !== 'TD' && dt !== 'TH') || hidden(d, styleOf(d))) continue
            fill()
            var col = cells.length
            cells.push(cellText(d, flagsFor(d, styleOf(d), f), ctx, dt === 'TH'))
            var span = Math.min(parseInt(attr(d, 'colspan'), 10) || 1, 50)
            for (var s = 1; s < span; s++) cells.push('')
            var rs = Math.min(parseInt(attr(d, 'rowspan'), 10) || 1, 500)
            for (var q = col; q < col + span; q++) down[q] = Math.max(down[q] || 0, rs - 1)
          }
          fill()
          if (cells.some(Boolean)) rows.push(cells)
        } else if (t === 'THEAD' || t === 'TBODY' || t === 'TFOOT') rowsOf(k)
      }
    })(n)
    if (!rows.length) return
    var cols = rows.reduce(function (m, r) { return Math.max(m, r.length) }, 0)
    // 한 칸짜리 표는 대개 배치용(메일 · 웹) — 칸을 문단으로 푼다
    if (cols < 2) {
      rows.forEach(function (r) { if (r[0]) out.push({ type: 'p', text: r[0].replace(/\\\|/g, '|') }) })
      return
    }
    var lines = rows.map(function (r) {
      var c = r.slice()
      while (c.length < cols) c.push('')
      return '| ' + c.join(' | ') + ' |'
    })
    var sep = '|' + new Array(cols + 1).join(' --- |')
    lines.splice(1, 0, sep)
    out.push({ type: 'table', text: lines.join('\n') })
    ctx.marked = true
  }

  function listBlock(n, f, ctx, out, ordered) {
    var num = parseInt(attr(n, 'start'), 10)
    if (!(num >= 0 && num < 1000)) num = 1
    var c = kids(n)
    for (var i = 0; i < c.length; i++) {
      var k = c[i]
      if (k.nodeType !== 1) continue
      var t = name(k)
      if (SKIP[t] || hidden(k, styleOf(k))) continue
      if (t === 'UL' || t === 'OL') { listBlock(k, f, ctx, out, t === 'OL'); continue }
      var g = flagsFor(k, styleOf(k), f)
      var segs = [], nested = []
      var cc = kids(k)
      for (var j = 0; j < cc.length; j++) {
        var d = cc[j]
        if (d.nodeType === 1 && (name(d) === 'UL' || name(d) === 'OL')) { nested.push(d); continue }
        collectInline({ childNodes: [d] }, g, segs, ctx)
      }
      var text = segLine(segs, ctx)
      if (text) {
        out.push({ type: 'li', text: (ordered ? Math.min(num, 999) + '. ' : '- ') + text })
        ctx.marked = true
        num++
      }
      nested.forEach(function (d) { listBlock(d, g, ctx, out, name(d) === 'OL') })
    }
  }

  function wordListItem(n, st) {
    return /mso-list/i.test(attr(n, 'style')) && !/mso-list\s*:\s*none/i.test(attr(n, 'style')) ||
      /\bMsoListParagraph/i.test(attr(n, 'class'))
  }

  // 문단형 블록 하나(P · DIV · H · Word 목록 문단)
  function textBlock(n, f, ctx, out, type, level) {
    var st = styleOf(n)
    var segs = []
    collectInline(n, f, segs, ctx)
    if (type === 'h') {
      // 제목은 이미 굵다 — 웹에서 복사하면 제목에 font-weight:600/700 이 붙어 와 「## **제목**」 이 된다
      segs.forEach(function (s) { s.b = false })
      var h = segLine(segs, ctx)
      if (h) { out.push({ type: 'h', text: new Array(Math.min(level, 3) + 1).join('#') + ' ' + h }); ctx.marked = true }
      return
    }
    var lines = segLines(segs, ctx)
    if (!lines.length) return
    if (type === 'p' && wordListItem(n, st)) {
      var first = lines[0]
      var m = WORD_BULLET_RE.exec(first)
      var body = m ? first.slice(m[0].length) : first
      if (body) {
        out.push({ type: 'li', text: (m && m[2] ? Math.min(+m[2], 999) + '. ' : '- ') + [body].concat(lines.slice(1)).filter(Boolean).join(' ') })
        ctx.marked = true
        return
      }
    }
    var al = alignOf(n, st)
    if (al) ctx.marked = true
    out.push({ type: type, text: lines.map(function (l) { return al && l ? '{' + al + '}' + l : l }).join('\n') })
  }

  function walk(n, f, ctx, out, pType) {
    var segs = []
    function flushLoose() {
      if (!segs.length) return
      var lines = segLines(segs, ctx)
      segs = []
      if (lines.length) out.push({ type: pType || 'line', text: lines.join('\n') })
    }
    var c = kids(n)
    for (var i = 0; i < c.length; i++) {
      var k = c[i]
      if (k.nodeType === 3) {
        var t = cleanText(k.nodeValue).replace(/\s+/g, ' ')
        if (t && (segs.length || t.trim())) segs.push({ text: t, b: f.b, i: f.i, u: f.u, s: f.s, code: f.code, href: f.href })
        continue
      }
      if (k.nodeType !== 1) continue
      var tag = name(k)
      if (SKIP[tag]) continue
      var st = styleOf(k)
      if (hidden(k, st)) continue
      if (tag === 'BR') { segs.push({ br: true }); continue }
      if (tag === 'IMG') { imgSeg(k, segs, ctx); continue }
      var g = flagsFor(k, st, f)
      if (!BLOCK[tag]) {
        // 블록을 품은 인라인(Google Docs 의 <b id="docs-internal-guid"> 등)은 투명한 그릇으로 본다
        if (hasBlockDesc(k)) { flushLoose(); walk(k, g, ctx, out, pType) }
        else collectInline({ childNodes: [k] }, f, segs, ctx)
        continue
      }
      flushLoose()
      if (/^H[1-6]$/.test(tag)) textBlock(k, g, ctx, out, 'h', +tag.charAt(1))
      else if (tag === 'UL' || tag === 'OL') listBlock(k, g, ctx, out, tag === 'OL')
      else if (tag === 'TABLE') tableBlock(k, g, ctx, out)
      else if (tag === 'HR') { out.push({ type: 'hr', text: '---' }); ctx.marked = true }
      else if (tag === 'PRE') {
        var code = preText(k).replace(/\n+$/, '')
        if (code.trim()) {
          if (/^```/m.test(code)) out.push({ type: 'line', text: code })
          else { out.push({ type: 'pre', text: '```\n' + code + '\n```' }); ctx.marked = true }
        }
      } else if (tag === 'BLOCKQUOTE') {
        var inner = []
        walk(k, g, ctx, inner, 'line')
        var q = inner.map(function (b) { return b.text }).join('\n').split('\n')
          .map(function (l) { return l.replace(/^(#{1,3} |\{(?:center|right)\})/, '') })
          .filter(Boolean).map(function (l) { return '> ' + l }).join('\n')
        if (q) { out.push({ type: 'quote', text: q }); ctx.marked = true }
      } else if (tag === 'P') textBlock(k, g, ctx, out, 'p')
      else if (tag === 'LI') listBlock({ childNodes: [k] }, g, ctx, out, false)   // 목록 밖에 떨어진 항목(부분 선택 복사)
      else if (hasBlockDesc(k)) walk(k, g, ctx, out, pType)
      else textBlock(k, g, ctx, out, 'line')
    }
    flushLoose()
  }

  function join(blocks) {
    var s = ''
    for (var i = 0; i < blocks.length; i++) {
      var b = blocks[i]
      if (!b.text) continue
      if (s) {
        var prev = blocks[i - 1]
        // 문단끼리는 빈 줄 하나 · 구조 블록(제목 · 목록 · 표 …)은 렌더러가 제 여백을 가진다
        s += (!STRUCT[b.type] && !STRUCT[prev.type] && (b.type === 'p' || prev.type === 'p')) ? '\n\n' : '\n'
      }
      s += b.text
    }
    return s.replace(/\n{3,}/g, '\n\n').trim()
  }

  // 코드 편집기(VS Code · IDE)에서 복사한 것 — 고정폭 글꼴 + 공백 보존. 통째로 코드 블록이 맞다
  //  판정은 **바깥 그릇**만 본다 — 붙여넣은 것 전체를 감싼 단 하나의 요소(사슬)가 <pre> 이거나
  //  고정폭 글꼴 + white-space:pre 이면 코드다. 글 중간의 코드 한 덩이(웹 문서)는 그 자리만 코드 블록이 된다.
  function significant(n) {
    var out = [], c = kids(n)
    for (var i = 0; i < c.length; i++) {
      var k = c[i]
      if (k.nodeType === 3 && cleanText(k.nodeValue).trim()) out.push(k)
      else if (k.nodeType === 1 && !SKIP[name(k)] && !hidden(k, styleOf(k))) out.push(k)
    }
    return out
  }
  function codeLike(root) {
    var n = root, mono = false
    for (var depth = 0; depth < 12; depth++) {
      var sig = significant(n)
      if (sig.length !== 1 || sig[0].nodeType !== 1) return false
      n = sig[0]
      if (name(n) === 'PRE') return true
      var st = styleOf(n)
      mono = mono || MONO_RE.test(st['font-family'] || '')
      if (mono && /^pre/.test(st['white-space'] || '')) return true
    }
    return false
  }

  /**
   * root(문서의 body 또는 그와 같은 모양의 노드) → { text, marked, code, skippedImages }
   *   text           게시판 표식 글
   *   marked         표식을 하나라도 넣었는가(없으면 일반 글 붙여넣기와 같다)
   *   code           코드 편집기에서 온 것 — 호출부가 text/plain 을 코드 블록으로 감싼다
   *   skippedImages  옮기지 못한 그림 수(외부 주소 · data: · 로컬 파일)
   */
  function fromNode(root, opts) {
    var ctx = { imagePrefix: (opts && opts.imagePrefix) || '', marked: false, skippedImages: 0 }
    if (codeLike(root)) return { text: preText(root).replace(/\n+$/, ''), marked: true, code: true, skippedImages: 0 }
    var blocks = []
    walk(root, { b: false, i: false, u: false, s: false, code: false, href: '' }, ctx, blocks, '')
    return { text: join(blocks), marked: ctx.marked, code: false, skippedImages: ctx.skippedImages }
  }

  function fromHtml(html, opts) {
    if (typeof DOMParser === 'undefined') return null
    // DOMParser 문서는 비활성이다 — 스크립트가 돌지 않고 그림을 내려받지 않는다
    var doc = new DOMParser().parseFromString(String(html || ''), 'text/html')
    return fromNode(doc.body || doc.documentElement, opts)
  }

  // 글(text/plain)이 HTML 코드인가 — 「HTML → 서식」 버튼의 판정
  function looksLikeHtml(s) {
    return /<\s*(?:!doctype\s+html|html|body|p|div|h[1-6]|ul|ol|li|table|tr|td|th|br|b|strong|i|em|a|span|blockquote|pre|code|hr|img)\b[^>]*>/i.test(String(s || ''))
  }

  window.STRIX_CMPASTE = { fromNode: fromNode, fromHtml: fromHtml, looksLikeHtml: looksLikeHtml }
})()
