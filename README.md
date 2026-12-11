<p align="center">
  <img src="icons/icon128.png" width="88" height="88" alt="TabDock logo" />
</p>

<h1 align="center">TabDock</h1>

<p align="center">
  <strong>Per-profile #keyword &amp; app-wise tab organizer, standalone window dock, and Tab Task Manager for Microsoft Edge (Manifest V3)</strong>
</p>

---

## Features

- **Per-Profile Workspace Across All Windows:** Automatically indexes every active window, tab, PWA window, and Edge Tab Group inside the current Edge profile while keeping each profile isolated.
- **Multi-Keyword Classification (`#YouTube`, `#Amazon`, `#anykeyword`):**
  - Auto-tag tabs using keyword rules matching title, URL, domain, or safe `/regex/` patterns.
  - Attach custom manual `#tags` inline to any tab or bulk selection.
  - Combine multiple `#tag` filter chips in **Match: ANY (`OR`)** or **Match: ALL (`AND`)** mode.
- **App-Wise Cross-Window Grouping:**
  - Automatically merges regional domains across open windows (e.g., `amazon.com`, `amazon.in`, `smile.amazon.co.uk` → **Amazon**, while keeping `aws.amazon.com` → **AWS**).
  - One-click **Gather to window**, **Create Edge Tab Group**, **Sleep all**, or **Close all**.
- **Use Anywhere — Normal Window, Tab, Side Panel, or Popup:**
  - Switch between **Standalone Normal Window** (`Alt+Shift+B`), **Full Browser Tab** (`Alt+Shift+T`), **Edge Side Panel**, and **Toolbar Popup**.
  - Configure your preferred default toolbar-click mode in **Settings**.
- **Tab Task Manager:**
  - Monitor live tab states (`Active`, `Playing Audio`, `Muted`, `Sleeping`, `Loading`, `Pinned`), idle duration, and system RAM / CPU usage.
  - Sleep individual or idle background tabs (`chrome.tabs.discard`) to reclaim memory immediately.
- **Google Material Design 3 + 10 VS Code Themes:**
  - Built-in **Theme Gallery** featuring Google Material 3 (**System Auto**, **Light**, **Dark**) plus **VS Code Dark Modern**, **VS Code Light Modern**, **One Dark Pro**, **Tokyo Night**, **Dracula**, **Monokai**, **GitHub Dark**, **Nord**, **Solarized Dark**, and **Solarized Light**.

---

## Live Search Syntax

Press `/` anytime to jump to the search bar:

| Query | Effect |
| :--- | :--- |
| `#youtube` | Show only tabs tagged `#YouTube` |
| `#youtube -shorts` | `#YouTube` tabs excluding `shorts` |
| `@amazon` or `app:amazon` | Filter to normalized **Amazon** app tabs across all windows |
| `win:2` | Filter to Window 2 (or custom window name) |
| `is:audio` / `is:sleeping` / `is:pinned` / `is:untagged` | Filter by live tab state |

---

## Install in Microsoft Edge (Per Profile)

1. Clone or download this repository.
2. Open Microsoft Edge in the profile you want to manage and go to `edge://extensions/`.
3. Enable **Developer mode**.
4. Click **Load unpacked** and select this repository folder.
5. Pin **TabDock** to the toolbar (repeat in any other Edge profile you use).

> Use **Settings → Export JSON / Import JSON** to share your `#keyword` rules and app aliases across Edge profiles.

---

## Security & Privacy

- **Zero `<all_urls>` host permissions** and zero content scripts injected into web pages.
- **Strict MV3 CSP** (`script-src 'self'; object-src 'none';`) with zero `innerHTML`, `eval`, or inline scripts.
- **Cache-first favicons** via Edge's local `/_favicon/` API to avoid extra external requests on sleeping tabs.
- **ReDoS & JSON import hardening** with regex backtracking checks, prototype-pollution key filtering, and 1 MB import validation.

---

## Running Tests

```bash
node --test tests/*.test.js
```
