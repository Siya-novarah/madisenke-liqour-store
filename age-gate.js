(() => {
  const storageKey = "madisenke-age-confirmed";
  if (localStorage.getItem(storageKey) === "true") return;

  const dialog = document.createElement("dialog");
  dialog.id = "age-gate";
  dialog.setAttribute("aria-labelledby", "age-gate-title");
  dialog.innerHTML = `
    <form class="age-gate-form">
      <h1 id="age-gate-title">Age confirmation</h1>
      <p>You must be 18 or older to enter Madisenke Liquor Store.</p>
      <label for="age-gate-input">Enter your age</label>
      <input id="age-gate-input" name="age" type="number" min="0" step="1" required autofocus>
      <p class="age-gate-error" id="age-gate-error" role="alert"></p>
      <button type="submit">Confirm age</button>
    </form>
  `;

  document.body.append(dialog);
  dialog.showModal();
  dialog.addEventListener("cancel", (event) => event.preventDefault());

  const form = dialog.querySelector("form");
  const ageInput = dialog.querySelector("#age-gate-input");
  const error = dialog.querySelector("#age-gate-error");

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const age = ageInput.valueAsNumber;

    if (!Number.isInteger(age) || age < 18) {
      error.textContent = "You must be at least 18 years old to enter.";
      ageInput.setAttribute("aria-invalid", "true");
      ageInput.focus();
      return;
    }

    localStorage.setItem(storageKey, "true");
    dialog.close();
    dialog.remove();
  });

  ageInput.addEventListener("input", () => {
    error.textContent = "";
    ageInput.removeAttribute("aria-invalid");
  });
})();
