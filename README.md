# Animate Your Shot

**One photo. Endless ways to animate.**

Animate Your Shot is a creative browser-based playground for turning a static photo into an interactive animation. You upload a picture, pick a visual style, and watch it come to life right on your screen.

I built this as a space to experiment with different ways of reimagining images in the browser—from glowing light formations to interactive text portraits.

## Visual Styles

Each style takes your photo and interprets it in a completely different way:

- **Drone Show** — Breaks your image down into a formation of glowing, drone-like lights that move and settle into place.
- **Living ASCII** — Rebuilds a portrait out of ASCII characters, complete with interactive facial animation and eye calibration.
- **Particle Universe** — Turns your photo into a colorful, interactive field of particles you can play around with.
- **Neon Pulse** — Traces the image into glowing, neon-style animated contours.

## Running Locally

You don't need any build tools or complicated setup to run this.

1. **Clone or download the repository:**
   ```bash
   git clone https://github.com/AryanDharia/animate-your-shot.git
   ```
2. **Open the project folder:**
   ```bash
   cd animate-your-shot
   ```
3. **Start a simple local static server** (recommended so browser modules and file loading behave cleanly):
   ```bash
   # Using Python
   python -m http.server 8000

   # Or using Node.js
   npx serve
   ```
   *(You can also use an editor extension like VS Code Live Server.)*
4. **Open the local address in your browser** (for example, `http://localhost:8000`).

## Built With

- **HTML**
- **CSS**
- **Vanilla JavaScript**

Everything currently runs directly in the browser—no backend is required for the basic experience.

## Project Status

Animate Your Shot is actively being improved. New tweaks, visual polish, and refinements are added as the project grows.

## Feedback & Suggestions

If you try it out and have ideas, spot a bug, or want to suggest a new visual style, feel free to open an issue or share your thoughts. Feedback is always welcome!
