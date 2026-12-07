# Contribuir a ZynkIDE

¡Gracias por ayudar a hacer crecer **ZynkIDE**! Este es un proyecto **Open Source bajo licencia MIT**.

## Cómo empezar en local

1. Haz fork y clona el repositorio:
   ```bash
   git clone https://github.com/yeosinn/Zynk-ide.git
   cd Zynk-ide
   npm install
   ```
2. Arranca la interfaz de desarrollo:
   ```bash
   npm run dev:desktop
   ```
3. Para validar antes de abrir un Pull Request:
   ```bash
   npm --workspace=apps/desktop run build
   cd apps/desktop/src-tauri && cargo check && cargo test
   ```

## Crear Extensiones Oficiales o de la Comunidad

Puedes crear extensiones directamente dentro del apartado **Extensiones -> Crear Extensión** de ZynkIDE usando el SDK `zynk.*`:

- `zynk.commands.register({ id, title, run })`
- `zynk.editor.getActiveFile()`, `getSelection()`, `replaceSelection()`, `insertAtCursor()`
- `zynk.statusBar.setBadge({ label, commandId, tooltip })`
- `zynk.menus.registerEditorAction({ commandId, title })`
- `zynk.ui.showToast(...)`, `zynk.ui.showOutput(title, content)`

Cualquier contribución con código limpio, sin lógica duplicada y tipos estrictos en TypeScript o Rust será bienvenida.
