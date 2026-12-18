# Project maintenance constraints

- When editing any trip subpage, including generated copies in `trips/**`, do not add or reintroduce a link, button, or control that returns to the private travel portal (`index.html` or `my-portal-999.html`), including labels such as “‹ 我的旅行”, “返回我的旅行”, or “回到我的旅行”. Remove markup, DOM containers, styles, or injection code dedicated only to that return control.
- Keep the root `index.html` and `my-portal-999.html` unchanged under this constraint, and preserve the portal's subpage links.
- Preserve share buttons and all share-related markup, scripts, and styles, along with trip settings controls, ordinary navigation, and all other page content.
