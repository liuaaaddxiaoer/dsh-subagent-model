# Subagent model

Picks a dedicated model and reasoning effort for subagents from the composer's
model menu, and shows the model a subagent session actually runs on.

## What it does

- Adds two rows to the composer model menu (`conversation.input.model.options`):
  **Subagent model** and **Subagent reasoning**.
- Each row opens its own detail pane (`conversation.input.model.pane`) inside
  the same card. The card grows with its content (240px minimum, up to 560px or
  the viewport width) so long model names are shown in full instead of being
  clipped at the native settings menu's fixed 240px.
- **Subagent model** lists the providers and models from the host's model
  catalog, with **Follow parent model** first. When the
  catalog has more than four models, a search box filters by model name and id
  (same fuzzy matcher the native model picker uses); empty groups are hidden.
- **Subagent reasoning** lists the reasoning efforts of the chosen model, with
  `Default` first unless the provider already declares a default effort.
  `off` is hidden for DeepSeek's own providers unless it is the default.
  The row only appears when the effective model (chosen or inherited) exposes
  reasoning metadata.
- Selecting a model or effort saves the route through
  `POST /api/subagent-model/route`; the host stores per-root-session routes in
  `~/.dsh/subagent-model/routes.json`. Choosing **Follow parent model** clears
  the route so subagents inherit the parent's model and effort.
- The composer normally collapses the main model seat to an icon-only button
  when its control row runs out of width. While this plugin is active, the main
  session's model name and effort stay visible in that button and the trailing
  controls wrap to their own line instead.
- Inside a subagent session, a read-only chip in the composer (`conversation.input.left`)
  shows the model that session resolved to.

## Interaction

- Detail panes mirror the native model picker: arrow keys move the highlight
  while focus stays in the search box, `Enter` / `Tab` picks the highlighted
  row, the selected row is focused on open and scrolled into view, and pending
  rows show the native ongoing dot.
- Group headings are sticky inside the card's scroll container and pick up the
  native stuck-header fill.

## Limitations

- The plugin only routes subagents; it does not add models or efforts that the
  host catalog does not expose.
- One-shot and external children may not report their resolved model in their
  descriptor, so the chip only appears when the session reports one.
- The desktop app loads plugins at startup; changes to this plugin take effect
  after restarting the app.
