/**
 * Client half: subagent model / reasoning-effort rows in the composer model
 * menu, plus a chip that shows a subagent Session's own model in its page.
 *
 * Rows follow the 0.3.0 menu contract: a root `button[role=menuitem]` carrying
 * `data-model-menu-pane` opens its own detail pane through `openPane`, and the
 * pane renders in `conversation.input.model.pane` under that key.
 *
 * Presentation mirrors the shipped ModelSelect (ui-model-selection) and
 * TeamModeToggle (ui-agent-team) row for row: same primitives (MenuGroup,
 * Input, StateDot and the product icons), same metrics, same tokens, no global
 * card-width override, and no inline <style> inside menu buttons.
 */
window.__ModuleLoader__.load({
  id: '@liuaaaddxiaoer/dsh-subagent-model',
  factory(require) {
    const React = require('react')
    const primitives = require('@deepseek-ai/dsh-client-ui-primitives/client')
    const {
      IconCheckOutlineRegular,
      IconChevronRightOutlineRegular,
      IconCloseFillRegular,
      Input,
      MenuGroup,
      StateDot,
    } = primitives
    const h = React.createElement
    const ns = 'dsh-subagent-model'
    const MENU_SLOT = 'conversation.input.model.options'
    const PANE_SLOT = 'conversation.input.model.pane'
    const CHIP_SLOT = 'conversation.input.left'
    const MODEL_KEY = 'subagent-model'
    const EFFORT_KEY = 'subagent-model-effort'
    const MARKER = 'X-DSH-Subagent-Model'
    const CLIENT_MARKER = 'X-DSH-Subagent-Model-Client'
    const SEP = '\u0001'
    const STYLE_ID = 'dsh-subagent-model-style'
    // DeepSeek's own routes accept `off`, but conversations with thinking off
    // give poor results; the shipped menu hides it unless it is the default.
    const OFF_HIDDEN_PROVIDERS = new Set(['deepseek-account', 'deepseek-official'])

    const messages = {
      zh: {
        menuLabel: '子智能体模型',
        effortLabel: '子智能体推理等级',
        followParent: '跟随父级模型',
        effortDefault: 'Default',
        effortFollowsParent: '跟随父级模型时，推理等级由父级决定',
        chipLabel: '子智能体模型',
        failed: '子智能体模型设置未保存',
        loading: '正在加载模型…',
        catalogFailed: '模型列表读取失败',
        catalogEmpty: '暂无可用模型',
        noEfforts: '当前模型未提供推理等级。',
        unavailable: '请选择模型',
        providerAccount: 'DeepSeek 账号',
        search: '搜索模型…',
        searchClear: '清除搜索',
        noMatch: '没有匹配的模型。',
        retry: '重新加载',
      },
      en: {
        menuLabel: 'Subagent model',
        effortLabel: 'Subagent reasoning',
        followParent: 'Follow parent model',
        effortDefault: 'Default',
        effortFollowsParent: 'Effort follows the parent while its model does',
        chipLabel: 'Subagent model',
        failed: 'The subagent model setting was not saved',
        loading: 'Loading models…',
        catalogFailed: 'Model list unavailable',
        catalogEmpty: 'No models available.',
        noEfforts: 'This model provides no reasoning effort levels.',
        unavailable: 'Select model',
        providerAccount: 'DeepSeek Account',
        search: 'Search models…',
        searchClear: 'Clear search',
        noMatch: 'No matching models.',
        retry: 'Reload',
      },
    }

    /* Metrics and tokens copied from ModelSelect.module.css (.cell, .option,
       .searchRow, .status, .empty, .error, .retry) and
       TeamModeToggle.module.css (.summary). The only rules aimed at shipped
       chrome are the two overrides right below: growing the model card with
       its content and keeping the main model seat's name visible. */
    const css = `
/* The shipped settings card is pinned to 240px, which clips our model names.
   Let it size to its content so names show in full, bounded by the viewport. */
[data-model-menu]:has(.dsh-sam-summary),
[data-model-menu]:has(.dsh-sam-pane) {
  width: fit-content;
  min-width: min(240px, calc(100vw - 24px));
  max-width: min(560px, calc(100vw - 24px)); }

/* The composer's control row collapses the main model seat to an icon when
   the left tools and the trailing group cannot share one line. Keep the model
   name and effort visible on that same line instead: let the trailing group
   shrink and middle-ellipsize the name (see installModelNameEllipsis below). */
[data-model-compact]:has(> [class*="_trailing"] [class*="_triggerIcon"]) {
  --dsh-composer-model-text-display: block;
  --dsh-composer-model-icon-display: none;
  flex-wrap: nowrap; }
[data-model-compact]:has(> [class*="_trailing"] [class*="_triggerIcon"]) > [class*="_trailing"] {
  flex: 0 1 auto;
  min-width: 0; }
[data-model-compact] button[class*="_trigger"]:has(> [class*="_triggerIcon"]) {
  max-width: 100%; }
[data-model-compact] button[class*="_trigger"]:has(> [class*="_triggerIcon"]) > [class*="_triggerEffort"] {
  flex-shrink: 0; }
/* 仅替换视觉呈现。保留原文及其固有宽度，让宿主继续用原文计算布局。 */
[data-dsh-sam-ellipsis] { position:relative; -webkit-text-fill-color:transparent; }
[data-dsh-sam-ellipsis]::after { content:attr(data-dsh-sam-ellipsis); position:absolute; inset:0;
  overflow:hidden; white-space:nowrap; -webkit-text-fill-color:currentColor; pointer-events:none; }

.dsh-sam-summary { box-sizing:border-box; display:flex; align-items:center; gap:6px; width:auto;
  min-width:100%; height:34px; padding:0 8px; border:none; border-radius:var(--dsw-radius-md);
  background:transparent; color:var(--dsw-alias-label-primary); font-family:inherit; font-size:13px;
  line-height:20px; font-weight:400; text-align:left; outline:none; cursor:pointer; }
.dsh-sam-summary:disabled { opacity:.5; cursor:default; }
.dsh-sam-summary:focus-visible { background:var(--dsw-alias-interactive-bg-hover); }
@media (hover: hover) {
  .dsh-sam-summary:not(:disabled):hover { background:var(--dsw-alias-interactive-bg-hover); }
}
.dsh-sam-summary-label { flex:0 0 auto; white-space:nowrap; }
.dsh-sam-state { flex:1 1 auto; min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;
  text-align:right; color:var(--dsw-alias-label-tertiary); }
.dsh-sam-chevron { flex:0 0 auto; width:12px; height:12px; color:var(--dsw-alias-label-tertiary); }

.dsh-sam-pane { display:flex; flex-direction:column; min-width:0; }
.dsh-sam-status, .dsh-sam-empty { padding:8px; color:var(--dsw-alias-label-tertiary);
  font-size:12px; line-height:18px; }
.dsh-sam-description { padding:4px 8px; color:var(--dsw-alias-label-secondary);
  font-size:12px; line-height:18px; overflow-wrap:anywhere; }
.dsh-sam-error { display:flex; align-items:flex-start; justify-content:space-between; gap:6px;
  margin-bottom:3px; padding:6px 7px; border-radius:var(--dsw-radius-md);
  background:var(--dsw-alias-interactive-bg-hover-danger); color:var(--dsw-alias-state-error-primary);
  font-size:11px; line-height:16px; }
.dsh-sam-retry { flex:0 0 auto; padding:0; border:none; background:transparent; color:inherit;
  font:inherit; font-weight:600; cursor:pointer; }

.dsh-sam-search-row { position:relative; flex-shrink:0; margin:2px 0 3px; }
.dsh-sam-search-row .dsh-sam-search { display:flex; height:auto; padding:5px 7px; border:0 solid transparent;
  border-radius:var(--dsw-radius-md); background:transparent; }
.dsh-sam-search-row .dsh-sam-search-with-query { padding-right:34px; }
.dsh-sam-search-row .dsh-sam-search input { flex:1 1 auto; min-width:0; padding:0; font-family:inherit;
  font-size:12px; line-height:normal; color:var(--dsw-alias-label-primary); }
@media (pointer: coarse) {
  .dsh-sam-search-row .dsh-sam-search input { font-size:16px; }
}
.dsh-sam-search-row .dsh-sam-search input::placeholder { color:var(--dsw-alias-label-caption); }
.dsh-sam-search-clear { position:absolute; top:50%; right:4px; transform:translateY(-50%);
  display:inline-flex; align-items:center; justify-content:center; width:24px; height:24px; padding:0;
  border:none; border-radius:50%; background:transparent; color:var(--dsw-alias-label-secondary);
  cursor:pointer; }
.dsh-sam-search-clear:focus-visible { outline:none; background:var(--dsw-alias-interactive-bg-hover); }
@media (hover: hover) {
  .dsh-sam-search-clear:hover { outline:none; background:var(--dsw-alias-interactive-bg-hover); }
}

.dsh-sam-groups:not([hidden]) { min-height:0; }
.dsh-sam-option { box-sizing:border-box; display:flex; align-items:center; gap:6px; width:auto;
  min-width:100%; min-height:34px; padding:5px 7px; border:none; border-radius:var(--dsw-radius-md);
  outline:none; background:transparent; color:inherit; font-family:inherit; text-align:left; cursor:pointer; }
.dsh-sam-option:focus-visible, .dsh-sam-option-active:not(:disabled) {
  background:var(--dsw-alias-interactive-bg-hover); }
@media (hover: hover) {
  .dsh-sam-option:not(.dsh-sam-model-option):hover:not(:disabled) {
    background:var(--dsw-alias-interactive-bg-hover); }
}
.dsh-sam-option:disabled { color:var(--dsw-alias-label-dimmed); cursor:default; }
.dsh-sam-model-option { max-width:100%; }
.dsh-sam-option-copy { display:flex; flex:1; flex-direction:column; min-width:0; }
.dsh-sam-option-name { overflow:hidden; color:inherit; font-size:13px; line-height:18px; font-weight:400;
  text-overflow:ellipsis; white-space:nowrap; }
.dsh-sam-check { display:grid; place-items:center; flex:0 0 14px; color:var(--dsw-alias-label-primary); }
.dsh-sam-check svg { width:14px; height:14px; }

.dsh-sam-chip { display:inline-flex; align-items:center; gap:4px; height:28px; box-sizing:border-box;
  padding:0 4px 0 8px; border:0; border-radius:var(--dsw-radius-sm); background:transparent;
  color:var(--dsw-alias-label-secondary); font-family:inherit; font-size:13px; line-height:20px;
  font-weight:400; white-space:nowrap; max-width:360px; }
.dsh-sam-chip-text { min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.dsh-sam-chip-effort { flex-shrink:1000; min-width:0; overflow:hidden; text-overflow:ellipsis;
  white-space:nowrap; color:var(--dsw-alias-label-caption); }
`

    const MODEL_TRIGGER_LABEL = 'button[class*="_trigger"]:has(> [class*="_triggerIcon"]) > [class*="_triggerLabel"]'

    /** Keep both ends of a too-long name: "Wb-ds4.1…new-api" instead of clipping the tail. */
    function fitMiddle(text, maxWidth, measure) {
      if (measure(text) <= maxWidth) return text
      const chars = Array.from(text)
      let low = 0
      let high = chars.length - 1
      let best = '…'
      while (low <= high) {
        const keep = (low + high) >> 1
        const head = Math.ceil(keep / 2)
        const tail = keep - head
        const candidate = chars.slice(0, head).join('') + '…' + (tail > 0 ? chars.slice(chars.length - tail).join('') : '')
        if (measure(candidate) <= maxWidth) { best = candidate; low = keep + 1 } else { high = keep - 1 }
      }
      return best
    }

    /** 仅在原文溢出时绘制中间省略；不改宿主文字或紧凑布局属性。 */
    function installModelNameEllipsis() {
      if (typeof document === 'undefined' || typeof MutationObserver === 'undefined' || typeof ResizeObserver === 'undefined') return () => {}
      const canvas = document.createElement('canvas')
      const context = typeof canvas.getContext === 'function' ? canvas.getContext('2d') : null
      const entries = new Map()
      const displayAttr = 'data-dsh-sam-ellipsis'

      function textNodeOf(label) {
        const walker = document.createTreeWalker(label, NodeFilter.SHOW_TEXT)
        let found = null
        for (let node = walker.nextNode(); node; node = walker.nextNode()) {
          if (!node.nodeValue || !node.nodeValue.trim()) continue
          if (found) return null
          found = node
        }
        return found
      }

      function refresh(entry) {
        const { label, observer, resize } = entry
        if (!label.isConnected) {
          observer.disconnect()
          resize.disconnect()
          label.removeAttribute(displayAttr)
          entries.delete(label)
          return
        }
        const text = textNodeOf(label)?.nodeValue
        const available = label.clientWidth
        let out = null
        if (text && context && available > 0 && label.scrollWidth > available) {
          const style = getComputedStyle(label)
          context.font = style.font || `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`
          out = fitMiddle(text, Math.max(0, available - 1), value => context.measureText(value).width)
        }
        if (label.getAttribute(displayAttr) === out) return
        if (out === null) label.removeAttribute(displayAttr)
        else label.setAttribute(displayAttr, out)
      }

      function attach(label) {
        if (entries.has(label)) return
        const entry = {
          label,
          observer: new MutationObserver(() => refresh(entry)),
          resize: new ResizeObserver(() => refresh(entry)),
        }
        entries.set(label, entry)
        entry.observer.observe(label, { subtree: true, childList: true, characterData: true })
        entry.resize.observe(label)
        refresh(entry)
      }

      function scan(root) {
        if (!root) return
        if (root.nodeType === 1 && typeof root.matches === 'function' && root.matches(MODEL_TRIGGER_LABEL)) attach(root)
        if (typeof root.querySelectorAll === 'function') root.querySelectorAll(MODEL_TRIGGER_LABEL).forEach(attach)
      }

      scan(document)
      const discovery = new MutationObserver(mutations => {
        for (const mutation of mutations) {
          for (const node of mutation.addedNodes) {
            if (node.nodeType === 1) scan(node)
          }
        }
      })
      const root = document.documentElement || document.body
      if (root) discovery.observe(root, { childList: true, subtree: true })
      return () => {
        discovery.disconnect()
        for (const { label, observer, resize } of entries.values()) {
          observer.disconnect(); resize.disconnect(); label.removeAttribute(displayAttr)
        }
        entries.clear()
      }
    }

    const desktop = typeof location !== 'undefined' && location.protocol === 'dsh-app:' && location.host === 'app'

    async function post(path, body) {
      const response = await fetch(`/api/subagent-model/${path}`, {
        method: 'POST',
        credentials: 'same-origin',
        mode: 'same-origin',
        redirect: 'error',
        cache: 'no-store',
        headers: {
          'Content-Type': 'application/json',
          [MARKER]: '1',
          ...(desktop ? { [CLIENT_MARKER]: 'desktop' } : {}),
        },
        body: JSON.stringify(body),
      })
      if (!response.ok) throw new Error(`subagent-model ${path} ${response.status}`)
      return response.json()
    }

    /** The shipped provider order: account first, official second, others keep catalog order. */
    function orderGroups(groups) {
      return [...groups].sort((left, right) =>
        (left?.id === 'deepseek-account' ? 0 : left?.id === 'deepseek-official' ? 1 : 2)
        - (right?.id === 'deepseek-account' ? 0 : right?.id === 'deepseek-official' ? 1 : 2))
    }

    /** Reasoning metadata for one exact route, or null when the model offers none. */
    function reasoningOf(groups, provider, model) {
      if (!Array.isArray(groups)) return null
      const group = groups.find(item => item?.id === provider)
      const found = group?.models?.find(item => item?.id === model)
      const reasoning = found?.reasoning
      return reasoning && typeof reasoning === 'object' ? reasoning : null
    }

    /** Whether one exact route still exists in the loaded catalog. */
    function hasModel(groups, provider, model) {
      if (!Array.isArray(groups)) return false
      const group = groups.find(item => item?.id === provider)
      return Array.isArray(group?.models) && group.models.some(item => item?.id === model)
    }

    /** Display name of one route, falling back to its raw model id. */
    function nameOf(groups, provider, model) {
      const group = Array.isArray(groups) ? groups.find(item => item?.id === provider) : undefined
      const found = group?.models?.find(item => item?.id === model)
      return found?.name ?? model
    }

    /* ------------------------------------------------------------------ *
     * Search: same tiers and tie-breaking as the shipped TextSearchIndex
     * (prefix 4, substring 3, word-start subsequence 2, description 1).
     * ------------------------------------------------------------------ */

    const WORD_CHAR = /[\p{L}\p{N}]/u
    const UPPER = /\p{Lu}/u
    const LOWER = /\p{Ll}/u
    const UNSPACED = /[\p{scx=Han}\p{scx=Hira}\p{scx=Kana}\p{scx=Hang}]/u

    function fold(value) {
      return String(value ?? '').normalize('NFKD').replace(/[\u0300-\u036f]/gu, '').normalize('NFKC').toLowerCase()
    }

    function wordStart(text, index) {
      if (index === 0) return true
      const char = String.fromCodePoint(text.codePointAt(index))
      const previous = String.fromCodePoint(text.codePointAt(index - 1))
      return !WORD_CHAR.test(previous) || UNSPACED.test(char) || (UPPER.test(char) && LOWER.test(previous))
    }

    /** Best score of one term over one model, or 0 when the term does not match. */
    function termScore(model, term) {
      const fuzzy = [model.name, model.id].filter(value => typeof value === 'string' && value !== '').map(fold)
      let best = 0
      for (const name of fuzzy) {
        const at = name.indexOf(term)
        if (at === 0) { best = Math.max(best, 4); continue }
        if (at > 0) { best = Math.max(best, 3); continue }
        let cursor = 0
        let startAt = -1
        for (let index = 0; index < name.length && cursor < term.length; index += 1) {
          if (name[index] === term[cursor]) {
            if (cursor === 0) startAt = index
            cursor += 1
          }
        }
        if (cursor === term.length && startAt >= 0 && wordStart(name, startAt)) best = Math.max(best, 2.5)
      }
      const description = typeof model.description === 'string' ? fold(model.description) : ''
      if (description && description.includes(term)) best = Math.max(best, 1)
      return best
    }

    /** Filter and rank one provider group's models; blank queries keep catalog order. */
    function searchModels(models, terms) {
      if (!terms.length) return models
      const ranked = []
      models.forEach((model, index) => {
        let score = 0
        for (const term of terms) {
          const hit = termScore(model, term)
          if (hit === 0) return
          score += hit
        }
        ranked.push({ model, score, index })
      })
      ranked.sort((left, right) => right.score - left.score || left.index - right.index)
      return ranked.map(entry => entry.model)
    }

    function parseTerms(query) {
      return String(query ?? '').trim().split(/\s+/u).map(fold).filter(term => term !== '')
    }

    /** One immutable snapshot per Session, shared by the rows, the panes and the chip. */
    function createStore() {
      let state = { route: undefined, catalog: null, saving: false, pending: null }
      const listeners = new Set()
      return {
        started: false,
        get: () => state,
        set: (patch) => {
          state = { ...state, ...patch }
          listeners.forEach(listener => listener())
        },
        subscribe: (listener) => {
          listeners.add(listener)
          return () => listeners.delete(listener)
        },
      }
    }

    return {
      inject: ['locale', 'slots', 'remote.session'],
      apply(ctx) {
        const stores = new Map()
        const catalogLoads = new Map()
        const reason = error => String(error?.message ?? error)

        ctx.effect(() => {
          if (typeof document === 'undefined') return () => {}
          const previous = document.getElementById(STYLE_ID)
          if (previous) previous.remove()
          const style = document.createElement('style')
          style.id = STYLE_ID
          style.textContent = css
          document.head.appendChild(style)
          return () => { if (style.isConnected) style.remove() }
        }, 'subagent-model: style')

        ctx.effect(() => installModelNameEllipsis(), 'subagent-model: main model name ellipsis')

        ctx.effect(() => ctx.locale.register(ns, messages), 'subagent-model: locale')
        const t = ctx.locale.bind(ns)

        function storeFor(sessionId) {
          let store = stores.get(sessionId)
          if (!store) { store = createStore(); stores.set(sessionId, store) }
          return store
        }

        /** The shipped per-session directory, whose catalog the model menu already loaded. */
        async function groupsFromDirectory(sessionId) {
          const directories = ctx.get('modelDirectories')
          if (!directories?.directoryFor) return { groups: null, why: 'modelDirectories absent' }
          const state = await directories.directoryFor(sessionId).load()
          const groups = Array.isArray(state?.groups) ? state.groups : []
          return groups.length ? { groups } : { groups: null, why: `directory empty (${state?.status ?? 'unknown'})` }
        }

        /** The Host-generation catalog RPC, used when the directory service yields nothing. */
        async function groupsFromRemote() {
          const response = await ctx.remote.session.modelCatalog()
          if (!response?.ok) return { groups: null, why: `remote ${response?.error?.code ?? 'failed'}` }
          const groups = Array.isArray(response.value?.groups) ? response.value.groups : []
          return groups.length ? { groups } : { groups: null, why: 'remote empty' }
        }

        /** Load provider groups once per Session, reporting why an empty result happened. */
        function ensureCatalog(sessionId) {
          const cached = catalogLoads.get(sessionId)
          if (cached) return cached
          const reasons = []
          const pending = groupsFromDirectory(sessionId)
            .catch((error) => { reasons.push(`directory: ${reason(error)}`); return { groups: null } })
            .then((first) => {
              if (first.groups) return first.groups
              if (first.why) reasons.push(first.why)
              return groupsFromRemote()
                .catch((error) => { reasons.push(`remote: ${reason(error)}`); return { groups: null } })
                .then((second) => {
                  if (second.groups) return second.groups
                  if (second.why) reasons.push(second.why)
                  void post('log', { line: `catalog unavailable for ${sessionId}: ${reasons.join(' | ')}` }).catch(() => {})
                  return []
                })
            })
          catalogLoads.set(sessionId, pending)
          return pending
        }

        function reloadCatalog(sessionId) {
          const store = storeFor(sessionId)
          catalogLoads.delete(sessionId)
          store.set({ catalog: null })
          ensureCatalog(sessionId)
            .then((groups) => { store.set({ catalog: groups }) })
            .catch(() => { store.set({ catalog: [] }) })
        }

        /** Read the saved route once per Session and share it with every view. */
        function useRouteState(sessionId) {
          const store = storeFor(sessionId)
          const state = React.useSyncExternalStore(store.subscribe, store.get)
          React.useEffect(() => {
            if (store.started) return
            store.started = true
            post('state', { sessionId })
              .then((value) => { store.set({ route: value?.route ?? null }) })
              .catch(() => { store.set({ route: null }) })
            ensureCatalog(sessionId)
              .then((groups) => { store.set({ catalog: groups }) })
              .catch(() => { store.set({ catalog: [] }) })
          }, [sessionId])
          return state
        }

        function commit(sessionId, next) {
          const store = storeFor(sessionId)
          store.set({ saving: true, pending: { route: next } })
          return post('route', { sessionId, route: next })
            .then((value) => { store.set({ route: value?.route ?? null, saving: false, pending: null }); return null })
            .catch((error) => { store.set({ saving: false, pending: null }); return reason(error) })
        }

        /** The parent Session's own selection, used for the follow-parent caption. */
        function useParent(props) {
          const useProjection = typeof props.useProjection === 'function' ? props.useProjection : null
          const projected = useProjection ? useProjection('modelSelection') : null
          return projected?.next ?? projected?.lastUsed ?? null
        }

        function isChild(props) {
          const addressed = props.useSession(session => session?.subagent != null) === true
          const useSessions = typeof props.useSessions === 'function' ? props.useSessions : null
          const listed = useSessions ? useSessions(state => state?.byId?.[props.sessionId]?.origin === 'subagent') === true : false
          return addressed || listed
        }

        function SummaryRow(props) {
          const { locked, saving, disabled, openPane, paneKey, title, value } = props
          return h('button', {
            type: 'button',
            role: 'menuitem',
            className: 'dsh-sam-summary',
            'data-model-menu-pane': paneKey,
            disabled: locked === true || saving === true || disabled === true,
            onClick: () => openPane({ key: paneKey, title }),
          },
          h('span', { className: 'dsh-sam-summary-label' }, title),
          h('span', { className: 'dsh-sam-state' }, value),
          h(IconChevronRightOutlineRegular, { className: 'dsh-sam-chevron' }))
        }

        function modelRowValue(state, parent) {
          if (state.route === undefined) return t('loading')
          if (state.route === null) {
            if (!parent?.model) return t('followParent')
            if (state.catalog === null) return t('loading')
            return nameOf(state.catalog, parent.provider, parent.model)
          }
          if (state.catalog === null) return t('loading')
          if (!hasModel(state.catalog, state.route.provider, state.route.model)) return t('unavailable')
          return nameOf(state.catalog, state.route.provider, state.route.model)
        }

        function ModelRow(props) {
          if (isChild(props)) return null
          return h(ModelRowInner, props)
        }

        function ModelRowInner(props) {
          const state = useRouteState(props.sessionId)
          const parent = useParent(props)
          return h(SummaryRow, {
            ...props,
            paneKey: MODEL_KEY,
            title: t('menuLabel'),
            value: modelRowValue(state, parent),
            saving: state.saving,
          })
        }

        function effortLabelOf(reasoning, effortId) {
          if (!effortId) return t('effortDefault')
          const efforts = Array.isArray(reasoning?.efforts) ? reasoning.efforts : []
          return efforts.find(item => item?.id === effortId)?.name ?? effortId
        }

        function EffortRow(props) {
          if (isChild(props)) return null
          return h(EffortRowInner, props)
        }

        function EffortRowInner(props) {
          const state = useRouteState(props.sessionId)
          const parent = useParent(props)
          if (state.route === undefined || state.catalog === null) return null
          let reasoning = null
          let effortId
          if (state.route) {
            reasoning = reasoningOf(state.catalog, state.route.provider, state.route.model)
            effortId = state.route.reasoningEffort ?? reasoning?.defaultEffort
          } else if (parent?.model) {
            reasoning = reasoningOf(state.catalog, parent.provider, parent.model)
            effortId = parent.reasoningEffort ?? reasoning?.defaultEffort
          }
          // The shipped menu hides the Effort row when the model publishes no reasoning metadata.
          if (!reasoning) return null
          return h(SummaryRow, {
            ...props,
            paneKey: EFFORT_KEY,
            title: t('effortLabel'),
            value: effortLabelOf(reasoning, effortId),
            saving: state.saving,
          })
        }

        function ModelPane(props) {
          if (isChild(props)) return null
          return h(ModelPaneInner, props)
        }

        function ModelPaneInner(props) {
          const { sessionId, locked, dismiss, reportFailure } = props
          const state = useRouteState(sessionId)
          const parent = useParent(props)
          const [query, setQuery] = React.useState('')
          const [highlighted, setHighlighted] = React.useState(null)
          const paneRef = React.useRef(null)
          const groupsRef = React.useRef(null)
          const searchRef = React.useRef(null)
          const itemRefs = React.useRef([])
          const didFocus = React.useRef(false)

          const groups = React.useMemo(() => orderGroups(Array.isArray(state.catalog) ? state.catalog : []).map(group => ({
            ...group,
            models: Array.isArray(group?.models) ? group.models : [],
            providerName: group?.id === 'deepseek-account' ? t('providerAccount') : (group?.name ?? group?.id),
          })), [state.catalog])
          const totalModels = groups.reduce((count, group) => count + group.models.length, 0)
          const showSearch = totalModels > 4
          const terms = React.useMemo(() => parseTerms(query), [query])
          const filtered = React.useMemo(() => groups
            .map(group => ({ ...group, models: searchModels(group.models, terms) }))
            .filter(group => group.models.length > 0), [groups, terms])

          const visible = []
          if (!terms.length) visible.push({ type: 'follow', key: 'follow' })
          for (const group of filtered) {
            for (const model of group.models) {
              visible.push({ type: 'model', key: `${group.id}${SEP}${model.id}`, group, model })
            }
          }
          const currentVisibleIndex = visible.findIndex(entry => entry.type === 'model'
            && state.route && state.route.provider === entry.group.id && state.route.model === entry.model.id)
          const activeIndex = visible.length === 0
            ? -1
            : Math.min(highlighted ?? Math.max(0, currentVisibleIndex), visible.length - 1)

          const busy = state.saving === true || locked === true

          const changeQuery = (next) => {
            setQuery(next)
            setHighlighted(0)
          }

          const chooseFollow = () => {
            if (busy) return
            if (state.route === null) { dismiss(); return }
            void commit(sessionId, null).then(failure => failure ? reportFailure(t('failed')) : dismiss())
          }

          const chooseModel = (group, model) => {
            if (busy) return
            const current = state.route
            if (current && current.provider === group.id && current.model === model.id) { dismiss(); return }
            const reasoning = model.reasoning
            const supported = id => Boolean(id) && Array.isArray(reasoning?.efforts)
              && reasoning.efforts.some(entry => entry?.id === id) === true
            // Prefer the parent's effort when the child model publishes it, else the model default.
            const effort = [parent?.reasoningEffort, reasoning?.defaultEffort].find(supported)
            const next = effort
              ? { provider: group.id, model: model.id, reasoningEffort: effort }
              : { provider: group.id, model: model.id }
            void commit(sessionId, next).then(failure => failure ? reportFailure(t('failed')) : dismiss())
          }

          const activate = (entry) => {
            if (!entry) return
            if (entry.type === 'follow') chooseFollow()
            else chooseModel(entry.group, entry.model)
          }

          // Drilled panes place their own initial focus: the search field when
          // there is one (fine pointers only), else the checked row or first row.
          React.useEffect(() => {
            if (didFocus.current || state.catalog === null) return
            didFocus.current = true
            const coarse = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches
            if (showSearch && !coarse) { searchRef.current?.focus(); return }
            const checked = paneRef.current?.querySelector('[role="menuitemradio"][aria-checked="true"]:not([disabled])')
            const first = checked ?? itemRefs.current.find(node => node && !node.disabled)
            first?.focus()
          }, [state.catalog, showSearch])

          // Keep the highlighted model in view while the search field holds focus.
          React.useEffect(() => {
            if (!showSearch || activeIndex < 0) return
            const node = itemRefs.current[activeIndex]
            if (node && typeof node.scrollIntoView === 'function') node.scrollIntoView({ block: 'nearest' })
          }, [activeIndex, showSearch, query, state.catalog])

          // Sticky provider headings: the card's own scroll container is the
          // shipped detail-pane viewport that wraps this pane.
          React.useEffect(() => {
            const groupsEl = groupsRef.current
            const pane = paneRef.current
            // The slot renders into a `display: contents` wrapper, so the
            // card's scroll container is the nearest scrolling ancestor.
            let viewport = pane?.parentElement ?? null
            while (viewport) {
              const overflowY = typeof getComputedStyle === 'function' ? getComputedStyle(viewport).overflowY : ''
              if (overflowY === 'auto' || overflowY === 'scroll') break
              viewport = viewport.parentElement
            }
            if (!groupsEl || !viewport) return
            const sections = [...groupsEl.querySelectorAll('[data-menu-group]')].flatMap((section) => {
              const heading = section.querySelector(':scope > [data-menu-group-heading]')
              return heading ? [{ section, heading }] : []
            })
            if (!sections.length) return
            const update = () => {
              const top = viewport.getBoundingClientRect().top
              for (const { section, heading } of sections) {
                const rect = section.getBoundingClientRect()
                const height = heading.getBoundingClientRect().height
                heading.toggleAttribute('data-stuck', rect.top < top && rect.bottom > top + height)
              }
            }
            update()
            viewport.addEventListener('scroll', update, { passive: true })
            window.addEventListener('resize', update)
            let observer = null
            if (typeof ResizeObserver !== 'undefined') {
              observer = new ResizeObserver(update)
              observer.observe(viewport)
              observer.observe(groupsEl)
            }
            return () => {
              viewport.removeEventListener('scroll', update)
              window.removeEventListener('resize', update)
              if (observer) observer.disconnect()
              for (const { heading } of sections) heading.removeAttribute('data-stuck')
            }
          }, [state.catalog, query, showSearch])

          const onKeyDown = (event) => {
            if (event.nativeEvent?.isComposing) return
            const key = event.key
            if (showSearch && (key === 'ArrowDown' || key === 'ArrowUp')) {
              event.preventDefault()
              event.stopPropagation()
              if (!busy && visible.length > 0) {
                const direction = key === 'ArrowDown' ? 1 : -1
                const from = activeIndex < 0 ? 0 : activeIndex
                setHighlighted((from + direction + visible.length) % visible.length)
                searchRef.current?.focus()
              }
              return
            }
            if (showSearch && event.target === searchRef.current && (key === 'Enter' || (key === 'Tab' && !event.shiftKey))) {
              if (key === 'Tab' && visible.length === 0) return
              event.preventDefault()
              event.stopPropagation()
              if (!busy && activeIndex >= 0) activate(visible[activeIndex])
              return
            }
            if (key === 'Tab' && !event.shiftKey) {
              const target = event.target
              if (target && typeof target.getAttribute === 'function'
                && target.getAttribute('role') === 'menuitemradio' && !target.disabled) {
                event.preventDefault()
                event.stopPropagation()
                target.click()
              }
            }
          }

          if (state.catalog === null) {
            return h('div', { className: 'dsh-sam-pane', ref: paneRef, onKeyDown },
              h('div', { className: 'dsh-sam-status' }, t('loading')))
          }

          if (state.catalog.length === 0) {
            return h('div', { className: 'dsh-sam-pane', ref: paneRef, onKeyDown },
              h('div', { className: 'dsh-sam-error' },
                h('span', null, t('catalogFailed')),
                h('button', { type: 'button', className: 'dsh-sam-retry', onClick: () => reloadCatalog(sessionId) }, t('retry'))))
          }

          if (totalModels === 0) {
            return h('div', { className: 'dsh-sam-pane', ref: paneRef, onKeyDown },
              h('div', { className: 'dsh-sam-empty', role: 'status' }, t('catalogEmpty')))
          }

          const indexByKey = new Map(visible.map((entry, index) => [entry.key, index]))
          const renderOption = (entry) => {
            const index = indexByKey.get(entry.key) ?? -1
            const isModel = entry.type === 'model'
            const selected = isModel
              ? Boolean(state.route && state.route.provider === entry.group.id && state.route.model === entry.model.id)
              : state.route === null
            const pending = state.saving === true && state.pending !== null && state.pending !== undefined
              && (isModel
                ? Boolean(state.pending.route && state.pending.route.provider === entry.group.id && state.pending.route.model === entry.model.id)
                : state.pending.route === null)
            const active = index === activeIndex && activeIndex >= 0
            const label = isModel ? (entry.model.name ?? entry.model.id) : t('followParent')
            return h('button', {
              type: 'button',
              key: `item:${entry.key}`,
              role: 'menuitemradio',
              'aria-checked': selected ? 'true' : 'false',
              className: 'dsh-sam-option dsh-sam-model-option' + (active ? ' dsh-sam-option-active' : ''),
              title: isModel ? label : undefined,
              disabled: busy,
              ref: (node) => { itemRefs.current[index] = node },
              onFocus: () => { if (index !== activeIndex) setHighlighted(index) },
              onMouseMove: () => {
                if (busy || index === activeIndex) return
                if (showSearch) setHighlighted(index)
                else itemRefs.current[index]?.focus()
              },
              onClick: () => activate(entry),
            },
            h('span', { className: 'dsh-sam-option-copy' },
              h('span', { className: 'dsh-sam-option-name' }, label)),
            h('span', { className: 'dsh-sam-check' },
              pending ? h(StateDot, { state: 'ongoing' }) : selected ? h(IconCheckOutlineRegular, null) : null))
          }

          const rows = []
          if (!terms.length) rows.push(renderOption(visible[0]))
          for (const group of filtered) {
            rows.push(h(MenuGroup, { key: `group:${group.id}`, label: group.providerName },
              group.models.map(model => renderOption({
                type: 'model',
                key: `${group.id}${SEP}${model.id}`,
                group,
                model,
              }))))
          }

          return h('div', { className: 'dsh-sam-pane', ref: paneRef, onKeyDown },
            showSearch ? h('div', { className: 'dsh-sam-search-row' },
              h(Input, {
                ref: searchRef,
                className: 'dsh-sam-search' + (query !== '' ? ' dsh-sam-search-with-query' : ''),
                type: 'text',
                role: 'searchbox',
                'aria-label': t('search'),
                placeholder: t('search'),
                value: query,
                readOnly: busy,
                onChange: event => changeQuery(event.target.value),
              }),
              query !== '' ? h('button', {
                type: 'button',
                className: 'dsh-sam-search-clear',
                'aria-label': t('searchClear'),
                disabled: busy,
                onClick: () => {
                  setQuery('')
                  setHighlighted(null)
                  searchRef.current?.focus()
                },
              }, h(IconCloseFillRegular, null)) : null) : null,
            h('div', {
              className: 'dsh-sam-groups',
              ref: groupsRef,
              role: 'menu',
              'aria-label': t('menuLabel'),
              hidden: filtered.length === 0,
            }, rows),
            filtered.length === 0 ? h('div', { className: 'dsh-sam-empty', role: 'status' }, t('noMatch')) : null)
        }

        function EffortPane(props) {
          if (isChild(props)) return null
          return h(EffortPaneInner, props)
        }

        function EffortPaneInner(props) {
          const { sessionId, locked, dismiss, reportFailure } = props
          const state = useRouteState(sessionId)
          const firstRef = React.useRef(null)
          const route = state.route
          const busy = state.saving === true || locked === true

          const reasoning = route ? reasoningOf(state.catalog, route.provider, route.model) : null
          const efforts = Array.isArray(reasoning?.efforts) ? reasoning.efforts : []
          const hidesOff = route !== null && route !== undefined && OFF_HIDDEN_PROVIDERS.has(route.provider)
          const offered = hidesOff ? efforts.filter(effort => effort.id !== 'off' || effort.id === reasoning?.defaultEffort) : efforts
          const items = [
            ...(reasoning && reasoning.defaultEffort === undefined ? [{ id: undefined, label: t('effortDefault') }] : []),
            ...offered.map(effort => ({ id: effort.id, label: effort.name ?? effort.id })),
          ]
          const effective = reasoning ? (route.reasoningEffort ?? reasoning.defaultEffort) : undefined
          const hasChosen = items.some(item => item.id === effective)

          React.useEffect(() => {
            if (hasChosen) return
            const target = firstRef.current
            if (target && !target.disabled) target.focus()
          }, [hasChosen, state.catalog, route])

          const chooseEffort = (effort) => {
            if (busy || !route) return
            if (effective === effort) { dismiss(); return }
            const next = effort
              ? { provider: route.provider, model: route.model, reasoningEffort: effort }
              : { provider: route.provider, model: route.model }
            void commit(sessionId, next).then(failure => failure ? reportFailure(t('failed')) : dismiss())
          }

          if (route === undefined || state.catalog === null) {
            return h('div', { className: 'dsh-sam-pane' }, h('div', { className: 'dsh-sam-status' }, t('loading')))
          }
          if (route === null) {
            return h('div', { className: 'dsh-sam-pane' },
              h('div', { className: 'dsh-sam-description' }, t('effortFollowsParent')))
          }
          if (!reasoning) {
            return h('div', { className: 'dsh-sam-pane' }, h('div', { className: 'dsh-sam-empty' }, t('noEfforts')))
          }

          return h('div', { className: 'dsh-sam-pane' },
            h('div', { className: 'dsh-sam-groups' },
              items.map((item, index) => {
                const chosen = item.id === effective
                const pending = state.saving === true && state.pending !== null && state.pending !== undefined
                  && Boolean(state.pending.route)
                  && state.pending.route.provider === route.provider
                  && state.pending.route.model === route.model
                  && state.pending.route.reasoningEffort === item.id
                return h('button', {
                  type: 'button',
                  key: item.id ?? 'provider-default',
                  role: 'menuitemradio',
                  'aria-checked': chosen ? 'true' : 'false',
                  className: 'dsh-sam-option',
                  ref: node => { if (index === 0) firstRef.current = node },
                  autoFocus: chosen || (!hasChosen && index === 0),
                  disabled: busy,
                  onClick: () => chooseEffort(item.id),
                },
                h('span', { className: 'dsh-sam-option-copy' },
                  h('span', { className: 'dsh-sam-option-name' }, item.label)),
                h('span', { className: 'dsh-sam-check' },
                  pending ? h(StateDot, { state: 'ongoing' }) : chosen ? h(IconCheckOutlineRegular, null) : null))
              }))
          )
        }

        function Chip(props) {
          const { sessionId, useSession } = props
          const isChildSession = useSession(session => session?.subagent != null)
          const useProjection = typeof props.useProjection === 'function' ? props.useProjection : null
          const selection = useProjection ? useProjection('modelSelection') : null
          if (!isChildSession) return null
          const current = selection?.next ?? selection?.lastUsed
          if (!current?.model) return null
          const title = current.reasoningEffort
            ? `${current.provider}/${current.model} · ${current.reasoningEffort}`
            : `${current.provider}/${current.model}`
          return h('span', {
            className: 'dsh-sam-chip',
            key: sessionId,
            title,
            'aria-label': `${t('chipLabel')}: ${title}`,
          },
          h('span', { className: 'dsh-sam-chip-text' }, current.model),
          current.reasoningEffort
            ? h('span', { className: 'dsh-sam-chip-effort' }, current.reasoningEffort)
            : null)
        }

        ctx.slots.inject(MENU_SLOT, () => ctx.slots.register({
          name: MENU_SLOT,
          id: 'subagent-model',
          order: 20,
          locale: ns,
          label: () => t('menuLabel'),
        }, props => h(React.Fragment, { key: props.sessionId },
          h(ModelRow, props),
          h(EffortRow, props))))

        ctx.slots.inject(PANE_SLOT, () => ctx.slots.register({
          name: PANE_SLOT,
          key: MODEL_KEY,
          locale: ns,
        }, props => h(ModelPane, { ...props, key: props.sessionId })))

        ctx.slots.inject(PANE_SLOT, () => ctx.slots.register({
          name: PANE_SLOT,
          key: EFFORT_KEY,
          locale: ns,
        }, props => h(EffortPane, { ...props, key: props.sessionId })))

        ctx.slots.inject(CHIP_SLOT, () => ctx.slots.register({
          name: CHIP_SLOT,
          id: 'subagent-model-chip',
          order: 30,
          locale: ns,
          label: () => t('chipLabel'),
        }, props => h(Chip, { ...props, key: props.sessionId })))
      },
    }
  },
})
