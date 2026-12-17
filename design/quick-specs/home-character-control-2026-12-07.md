# Quick spec: direct control at home

Authorized request: let the player move a character at home. Desktop, existing art and economy preserved.

- Default controlled character is An. A visible select lists An and all owned companions; clicking a resident also selects them.
- WASD/arrows move the selected resident; clicking open ground issues an obstacle-aware route. Keyboard input cancels click movement. Buildings remain selectable, and residents take priority over building click zones.
- Only the selected resident's autonomous wandering stops. The rest continue their existing AI. Releasing control resumes the selected resident's work/patrol/rest decisions from their current location.
- A marker identifies the controlled resident; a destination marker shows click movement. Production, assignments, team selection and saved inventory do not change.
- Leaving the home page, opening dialogs and losing focus clear held movement. Unowned characters cannot be controlled.
- Validate selection, real displacement, arrival, building collision, AI resumption, assignment preservation and offline packaging with browser input. Retain a desktop screenshot.
