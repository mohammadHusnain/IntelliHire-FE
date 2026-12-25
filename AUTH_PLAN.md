# Login and Registration: design plan

Status: **built** on 25 December 2026, all stages. Not committed or pushed.

Starts after the product film is on the page. Work happens in `IntelliHire-FE-main/frontend`. Nothing is committed or pushed.

## 1. What is there today

Files: `pages/public/LoginPage.jsx`, `pages/public/RegisterPage.jsx`, `components/layout/AuthLayout.jsx`, `components/shared/AuthField.jsx`, `ForgotPasswordModal.jsx`, `ResendVerification.jsx`.
The layout is shared by six pages: login, register, reset password, verify email, accept invitation, submit company again.
`AuthField` is also used inside the dashboards, so it must not change its look there.

| # | Problem | Where |
|---|---|---|
| 1 | The pages look like another product: old serif headings with italic words, stronger orange, orange buttons, while the landing page is DM Sans, paper, black buttons, one orange accent | both |
| 2 | White text on orange buttons and on the orange panel is hard to read (about 3.6:1) | both |
| 3 | Three invented customer quotes with invented names | right panel |
| 4 | Decoration that says nothing: robot picture, glass cards, blur, a blinking "AI interviewer live" | right panel |
| 5 | The way to the other page is said twice on Login, and is a small grey line; the form jumps when you switch | both |
| 6 | Tab goes Email, Forgot password, Password. The link stands in the way | Login |
| 7 | "Step 1 of 4" changes to "of 2" when "Hire talent" is picked; the steps have no names | Register |
| 8 | A failed step does not move to the first wrong field; long steps hide the error | Register |
| 9 | The two account types are not real radio buttons: arrow keys do nothing | Register |
| 10 | The role list cannot be used with arrow keys, and closing it loses your place | Register |
| 11 | "Strong" and "Weak" do not say what to change; the server refuses all-number passwords, the form does not say so | Register |
| 12 | Five near-copies of the same coloured message box | Login |

## 2. Direction

Same rules as the landing page: paper ground, DM Sans, black pill buttons, thin lines, orange only as an accent, no invented people or numbers.

**Layout.** Two halves from 1024 px: the form left, a grey panel right (the same grey as the panels on the landing page). Below that only the form.
The form starts at the same height and has the same width on both pages, so moving between them feels like turning a tab.

**Moving between the pages.** One switch above the form: `Log in | Create account`. Real links, the current one marked. The two old text lines go.

**The right panel shows the product, and answers the form.**
- Login, and Register before a choice: the drawer of 34 roles (the Hairline figure from the landing page).
- Register, "Practise interviews": the same drawer. The card of the role you pick stands up in orange, with its name under it.
- Register, "Hire talent": the ranked shortlist from the landing page, marked "Sample data".
- The other four pages: the drawer with their own headline.
The figure is loaded only on wide screens, after the form.

**Form.**
- Fields 48 px high, no icons inside, labels above, errors under the field in words. Focus is a black ring, as on the landing page.
- Login: Forgot password sits under the password field, after it in Tab order.
- Register: named steps (Account, Role and skills, Links and CV, Review); done steps can be clicked. The count appears after the account type is known.
- A failed step moves to its first wrong field. A new step moves the focus to its title.
- Account type: real radio buttons. Role: a search field with a list, arrow keys, Enter and Escape.
- Password: the two rules the server really has (8 characters, not only numbers) tick themselves while you type; the strength bar stays.
- Loading: the button keeps its size, says what is happening, and cannot be pressed twice.

## 3. What does not change

API calls, the auth store, routes and guards, the validation rules and their messages, server error mapping, demo mode, `?role=` and `?target=`, the notices after an expired session, resend and countdown.

## 4. How

All new looks live in one scoped class, `.auth` on top of `.landing-theme`. The old class names (`field`, `btn-primary`, `link-brand`, `display`) get their new look there, so the four sister pages follow without being rebuilt and the dashboards stay as they are.

| Stage | Work | Check |
|---|---|---|
| 1 | `AuthLayout` (shell, switch, panel), `auth.css`, one `AuthNotice` for all messages | all six pages open, phone to desktop |
| 2 | Login, forgot password window | tests, errors, countdown, keyboard |
| 3 | Register: steps, account type, role search, password rules, CV, review | tests, every step for both account types |
| 4 | Both pages at 320, 375, 768, 1024, 1440, 1920; keyboard; contrast; reduced motion; no sideways scroll; jump when switching | pictures and measurements |
| 5 | Lint, all tests, 21st design check, production build | compared with the known failures of this computer |

## 5. Skills and references

- **21st**: [LangSmith sign up](https://21st.dev/ref/live-screen-lang-chain/6a42acd4158e5389) (switch on the form, password rules that tick), [Onboarding Wizard Form](https://21st.dev/@cnippet-dev/components/v-form-8) (named steps), [Login](https://21st.dev/@lavikatiyar/components/login) (one strong object beside a quiet form). Structure only, no code or look taken.
- **Hallmark**: no italic word in a heading, no invented quotes, focus visible at once, only transform and opacity move.
- **Unslop**: glass, blur, blinking dot and field icons go; one bright thing on the screen.
- **Hairline**: the drawer figure is used again, now driven by the form.
- **Astryx**: reference for field anatomy only (label, status, description). Its styling system is not added.
