type RenderAlertOptions = {
  type: "success" | "info" | "warning" | "danger";
  message: string;
};

/**
Shows a message in the page's `<alert-component>`. Setting `type` also
re-shows the alert if the buyer previously dismissed it.

@param {RenderAlertOptions} options - The alert type and message to show.
@returns {void}
*/
export function renderAlert({ type, message }: RenderAlertOptions) {
  const alertComponentElement =
    document.querySelector<HTMLElement>("alert-component");
  if (!alertComponentElement) {
    return;
  }

  alertComponentElement.setAttribute("type", type);
  alertComponentElement.textContent = message;
}
