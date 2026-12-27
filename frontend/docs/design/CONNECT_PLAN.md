# New section: from the interview to the tools you use

Status: planned, then built in the same pass. Branch `IntelliHire-frontend`, frontend only.

## What it is made from

Two pictures of the old landing page:

1. **A candidate in an interview** (`herosection image intellihire.png`). The photograph in it is 959 px wide and has a video bar burned into it.
2. **A list of five tools** (`section 2 image intellihire.png`): BambooHR, Slack, Zapier, Workable, Greenhouse.

A picture of an interface can never be sharp on every screen. So the photograph is cut out and enlarged, and everything around it is drawn again in code: it stays sharp at any size, can be read by a screen reader, and can move.

- Photograph: cropped above the video bar, enlarged twice (Lanczos, then corrected until it shrinks back to the original), lightly sharpened, blue blackboard to charcoal so it belongs to our palette. Nothing is invented and the face is not changed. Four sizes, 17 to 80 KB.
- Logos: vector.

## One idea

**An interview gives a score, and the score travels.** The orange dot of our logo is the score. It leaves the interview and becomes the knob of the switch of each tool.

- **Purpose.** Answer "will this fit with what we already use?" by letting the visitor plug a tool in.
- **Layout.** One dark stage, as wide as the page. The candidate fills the left and the middle. The question, the voice and the score lie on a white card at the bottom left, clear of the face. The five tools stand on the calm dark side of the photograph.
- **Motion, once, when seen (about 6 s).** The photograph opens. The question is asked word by word. The voice moves. The score counts up. Then the dot flies to three tools, one after another, and each plug drops into its socket. After that nothing runs until somebody touches a switch.
- **Phone and tablet.** The photograph on top, the card over its lower edge, the tools below.
- **Reduced motion.** Everything stands in its final place.
- **Performance.** Only transform and opacity. No timer runs at rest. Loaded only when the visitor comes near, like every section.

## What each of the five skills gives

| Skill | Used for |
| --- | --- |
| 21st | References: a list of tools with one line of purpose ([Mailchimp](https://21st.dev/community/sites?site=mailchimp.com&section=08-section), [Otter](https://21st.dev/community/sites?site=otter.ai&section=08-section)), a signal that travels from the middle to each tool ([Animated Beam, Magic UI](https://21st.dev/@dillionverma/components/animated-beam)), a plug as the sign of a connection ([Plug Button](https://21st.dev/@movin/components/plug-button)). The Slack logo. The final check of the code |
| hairline-create | The strip with five plugs, in the same line drawing as the CV drawer and the stairs |
| hallmark | One idea, one signature, nothing invented; pictures shown large; every control with focus, hover and rest |
| unslop | The photograph is the one rich thing, everything around it is quiet; plain words; one accent; no movement that loops |
| astryx-reference | How a switch behaves: one label, one description, the state always told by the page and never only by colour. The library itself is not added: it would be a second design system |

## What is true today

There is no connection to any of these five tools in the backend. The section says so: the list is marked "Planned", and the line below names what does exist: a report as PDF, the candidates as CSV. When a connection is ready, set `PLANNED` in `connect/tools.js` to `false`.

The interview card shows what the product really gives for one answer of a screening interview: a score out of ten and its four criteria. Interviews are spoken, not filmed, so there is no video bar. As with every photograph on the page, no name and no quote stand next to the person.
