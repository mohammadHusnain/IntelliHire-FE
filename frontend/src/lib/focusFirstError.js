/** After a form was refused: go to the first field that is wrong, once the errors are on the page. The save button can be far below it on a phone. */
export const focusFirstError = () => requestAnimationFrame(() => document.querySelector('main [aria-invalid="true"]')?.focus());
