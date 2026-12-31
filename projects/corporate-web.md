# Corporate website platform
**Custom WordPress engineering**

## Scope
A corporate website implemented as a custom WordPress must-use plugin, with reusable templates and shared front-end assets rather than a visual page builder.

## Technical approach
- Server-side view routing with an explicit set of permitted views.
- Modular templates, semantic HTML, native CSS and JavaScript.
- Responsive layouts and reusable interaction patterns.
- Docker Compose development stack with PHP 8.3 and MariaDB.

## Architecture overview
```mermaid
flowchart LR
  Browser --> WordPress
  WordPress --> CustomPlugin["Custom MU plugin"]
  CustomPlugin --> Templates["Templates & shared assets"]
  WordPress --> Database["MariaDB"]
```

## Engineering considerations
A custom implementation makes template behavior and asset ownership explicit. It also requires careful validation of responsive layouts, navigation and regression behavior when shared components change.

This overview excludes client content, assets, production URLs and source code.
