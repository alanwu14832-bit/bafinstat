// Runs before the app (a separate file so the Content-Security-Policy can forbid inline scripts).
// 1) Apply the persisted theme before first paint to avoid a flash.
try {
  var t = localStorage.getItem('bafin.theme')
  if (t === 'light' || t === 'dark') document.documentElement.setAttribute('data-theme', t)
} catch (e) {}
// 2) Restore a deep link handed over by 404.html (see public/404.html).
var handedOver = window.location.search[1] === '/';
(function (l) {
  if (l.search[1] === '/') {
    var decoded = l.search.slice(1).split('&').map(function (s) { return s.replace(/~and~/g, '&') }).join('?')
    window.history.replaceState(null, null, l.pathname.slice(0, -1) + decoded + l.hash)
  }
})(window.location)
// 3) A link into a saved older version of the site (網站版本), /v/<id>/players, that the host answered with the live
//    site's page: hand it to that version's own page, which restores the path the way 2) does. Once only: a version no
//    longer kept is answered with this page again, and the two steps went round for ever (2026-12-23).
;(function (l, s) {
  var base = s && s.src ? new URL(s.src).pathname.replace(/boot\.js$/, '') : '/'
  if (/\/v\/[^/]+\/$/.test(base) || l.pathname.indexOf(base) !== 0) return // this already is a saved copy
  var m = l.pathname.slice(base.length).match(/^v\/([^/]+)\/(.+)$/)
  if (!m || handedOver) return
  l.replace(base + 'v/' + m[1] + '/?/' + m[2].replace(/&/g, '~and~') + (l.search ? '&' + l.search.slice(1).replace(/&/g, '~and~') : '') + l.hash)
})(window.location, document.currentScript)
// 4) The web fonts. Their list is 270 KB over the wire (中文 in two families, a rule per slice), and on a slow phone it
//    was downloading beside the app itself. A device that fetched it within the day (the mark below) asks at once: it
//    comes from the browser's cache. Otherwise it is asked for once the first page has its content (the app says so:
//    `bafin:content`, lib/contentShown.ts), or 8 s after the page loaded; until then the text is in the device's fonts.
;(function (meta) {
  if (!meta || !meta.content) return
  var KEY = 'bafin.fonts.at', asked = false
  var ask = function () {
    if (asked) return
    asked = true
    var link = document.createElement('link')
    link.rel = 'stylesheet'
    link.href = meta.content
    link.setAttribute('data-fonts', '')
    link.onload = function () { try { localStorage.setItem(KEY, String(Date.now())) } catch (e) {} }
    document.head.appendChild(link)
  }
  var at = 0
  try { at = Number(localStorage.getItem(KEY)) || 0 } catch (e) {}
  if (at && Date.now() - at < 20 * 3600 * 1000) return ask()
  window.addEventListener('bafin:content', ask)
  window.addEventListener('load', function () { setTimeout(ask, 8000) })
})(document.querySelector('meta[name="bafin-fonts"]'))
