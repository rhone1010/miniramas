/* public/track.js
 *
 * Liten & Co — client analytics.
 *
 * Standalone so portraits.html needs one line added, not surgery on 9,700.
 * Add before the closing </body>:
 *     <script src="/track.js"></script>
 *
 * Exposes window.track(name, props). Everything else is automatic:
 *   - anon_id cookie (1 year), session_id (30-min idle)
 *   - first-touch campaign capture, stored once and never overwritten
 *   - batching, and a sendBeacon flush on tab close so exits are recorded
 *
 * Never throws. Never blocks. A lost event is never worth a broken craft.
 */
(function () {
  'use strict'

  if(window.__litenAnalyticsStarted)return;window.__litenAnalyticsStarted=true;
  function permitted(){return !!window.LitenConsent?.allows('analytics')}
  if(!permitted())return;
  var ENDPOINT   = '/api/v1/events'
  var ANON_KEY   = 'liten_anon'
  var UTM_KEY    = 'liten_utm'
  var SESS_KEY   = 'liten_sess'
  var SESS_TS    = 'liten_sess_ts'
  var SEQ_KEY    = 'liten_seq'
  var SESSION_MS = 30 * 60 * 1000
  var YEAR_S     = 60 * 60 * 24 * 365

  function uuid () {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID()
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (c) {
      var r = (Math.random() * 16) | 0
      var v = c === 'x' ? r : (r & 0x3) | 0x8
      return v.toString(16)
    })
  }

  function getCookie (name) {
    var m = document.cookie.match('(^|;)\\s*' + name + '\\s*=\\s*([^;]+)')
    return m ? decodeURIComponent(m.pop()) : null
  }

  function setCookie (name, value, maxAge) {
    try {
      document.cookie = name + '=' + encodeURIComponent(value) +
        ';path=/;max-age=' + maxAge + ';samesite=lax' +
        (location.protocol === 'https:' ? ';secure' : '')
    } catch (e) {}
  }

  /* ---- identity ---- */

  var anonId = getCookie(ANON_KEY)
  var isNewVisitor = false
  if (!anonId) {
    anonId = uuid()
    isNewVisitor = true
    setCookie(ANON_KEY, anonId, YEAR_S)
  }

  function sessionId () {
    var now = Date.now()
    var id, ts
    try {
      id = sessionStorage.getItem(SESS_KEY)
      ts = parseInt(sessionStorage.getItem(SESS_TS) || '0', 10)
    } catch (e) { return uuid() }
    if (!id || !ts || (now - ts) > SESSION_MS) {
      id = uuid()
      try { sessionStorage.setItem(SESS_KEY, id); sessionStorage.setItem(SEQ_KEY, '0') } catch (e) {}
    }
    try { sessionStorage.setItem(SESS_TS, String(now)) } catch (e) {}
    return id
  }

  /* ---- first-touch attribution ---- */

  var UTM_FIELDS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content',
                    'utm_term', 'fbclid', 'gclid', 'ttclid']

  function captureUtm () {
    var existing = getCookie(UTM_KEY)
    if (existing) { try { return JSON.parse(existing) } catch (e) { return null } }

    var params = new URLSearchParams(location.search)
    var found = {}
    var any = false
    UTM_FIELDS.forEach(function (f) {
      var v = params.get(f)
      if (v) { found[f] = v.slice(0, 200); any = true }
    })
    if (document.referrer && document.referrer.indexOf(location.host) === -1) {
      found.referrer = document.referrer.slice(0, 400)
      any = true
    }
    found.landing = location.pathname.slice(0, 200)

    if (!any) return null
    setCookie(UTM_KEY, JSON.stringify(found), YEAR_S)
    return found
  }

  var utm = captureUtm()

  /* ---- owner_key ---- *
   * Read-only. Set by the app; we only report it so the panel can join to
   * identity_map. If the app stores it elsewhere, adjust this one function. */
  function ownerKey () {
    try {
      return localStorage.getItem('liten_owner_key') ||
             localStorage.getItem('owner_key') ||
             getCookie('owner_key') || null
    } catch (e) { return null }
  }

  /* ---- queue & transport ---- */

  var queue = []
  var timer = null
  var FLUSH_MS = 5000
  var FLUSH_MAX = 20

  function payload () {
    var events = queue.splice(0, queue.length)
    return JSON.stringify({ events: events })
  }

  function flush (useBeacon) {
    if(!permitted()){queue=[];return}
    if (!queue.length) return
    var body = payload()
    try {
      if (useBeacon && navigator.sendBeacon) {
        navigator.sendBeacon(ENDPOINT, new Blob([body], { type: 'application/json' }))
        return
      }
      fetch(ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: body,
        keepalive: true,
      }).catch(function () {})
    } catch (e) {}
  }

  function schedule () {
    if (timer) return
    timer = setTimeout(function () { timer = null; flush(false) }, FLUSH_MS)
  }

  /* Per-session event counter. With the timestamp it lets reports order a batch exactly. */
  function nextSeq () {
    try {
      var n = parseInt(sessionStorage.getItem(SEQ_KEY) || '0', 10) + 1
      sessionStorage.setItem(SEQ_KEY, String(n))
      return n
    } catch (e) { return null }
  }

  function track (name, props) {
    try {
      if (!name || !permitted()) return
      var sid = sessionId()           /* first: a new session resets the counter */
      queue.push({
        name: name,
        eid: uuid(),                  /* the same event sent twice (retry) carries the same eid, so it is counted once */
        seq: nextSeq(),
        anon_id: anonId,
        session_id: sid,
        owner_key: ownerKey(),
        series: (props && props.series) || null,
        props: props || {},
        path: location.pathname,
        referrer: document.referrer || null,
        utm: utm,
        ts: Date.now(),
      })
      if (queue.length >= FLUSH_MAX) { flush(false) } else { schedule() }
    } catch (e) {}
  }

  window.addEventListener('liten:consentchange',function(){if(!permitted()){queue=[];clearTimeout(timer);timer=null}});
  window.track = track

  /* ---- action capture ----
   * The pages are single-page apps, so a page_view says nothing about what a visitor DID. The app's own API
   * calls are the reliable record of that, so we watch them: which endpoint, the HTTP status, and (for the
   * credit gate only, whose body holds no photograph) the Series and effect ids chosen.
   *
   * It never alters, delays or reads a request or response: the original fetch is called first, unchanged, and
   * its promise returned untouched. It never reads a response body and never clones a response. Photographs,
   * prompts and results are never touched. Every step is guarded; a failure here is silent and harmless.
   * Same consent gate as everything else in this file. Off switch: window.LITEN_ACTION_CAPTURE = false.
   */
  function classify (method, path) {
    if (method !== 'POST') return null
    var m = path.match(/^\/api\/v1\/(portraits|pets|groups)\/(analyze|generate)$/)
    if (m && m[2] === 'analyze') return { start: 'upload_start', ok: 'upload_complete', series: m[1] }
    if (m && m[2] === 'generate') return { ok: 'craft_complete', fail: 'craft_fail', series: m[1] }
    if (/^\/api\/v1\/portraits\/curate-(effects|upper-body)$/.test(path)) return { ok: 'suggestions_shown', series: 'portraits' }
    if (path === '/api/v1/credits/gate') return { ok: 'craft_start', gate: true }
    if (path === '/api/v1/print/checkout') return { ok: 'print_checkout_open' }
    if (path === '/api/v1/checkout' || path === '/api/v1/baskets' || path === '/api/v1/credits/purchase') return { ok: 'checkout_open' }
    return null
  }

  function withStatus (props, status) {
    var out = {}
    for (var k in props) if (Object.prototype.hasOwnProperty.call(props, k)) out[k] = props[k]
    out.status = status
    return out
  }

  function watch (input, init, promise) {
    var url = typeof input === 'string' ? input : (input && input.url) || ''
    var method = String((init && init.method) || (input && input.method) || 'GET').toUpperCase()
    var u = new URL(url, location.href)
    if (u.origin !== location.origin) return
    var rule = classify(method, u.pathname)
    if (!rule) return
    var props = rule.series ? { series: rule.series } : {}
    if (rule.gate && init && typeof init.body === 'string' && init.body.length <= 4000) {
      try {
        var b = JSON.parse(init.body)
        if (b && typeof b.series === 'string') props.series = b.series
        if (b && Array.isArray(b.presets)) props.effects = b.presets.filter(function (x) { return typeof x === 'string' }).slice(0, 12)
        if (b && typeof b.count === 'number') props.n = b.count
      } catch (e) {}
    }
    if (rule.start) track(rule.start, props)
    promise.then(function (res) {
      var status = res && typeof res.status === 'number' ? res.status : 0
      if (status >= 200 && status < 300) track(rule.ok, withStatus(props, status))
      else if (rule.fail) track(rule.fail, withStatus(props, status))
    }, function () {
      if (rule.fail) track(rule.fail, withStatus(props, 0))
    })
  }

  function observeActions () {
    try {
      if (window.LITEN_ACTION_CAPTURE === false) return
      if (window.__litenFetchObserved || typeof window.fetch !== 'function') return
      window.__litenFetchObserved = true
      var original = window.fetch
      window.fetch = function (input, init) {
        var result = original.apply(this, arguments)
        try { watch(input, init, result) } catch (e) {}
        return result
      }
    } catch (e) {}
  }
  observeActions()

  /* ---- automatic events ---- */

  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'hidden') flush(true)
  })
  window.addEventListener('pagehide', function () { flush(true) })

  track('session_start', { entry_path: location.pathname, is_new_visitor: isNewVisitor })
  track('page_view', { path: location.pathname, title: document.title })
})()
