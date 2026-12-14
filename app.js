(() => {
  "use strict";

  // Field names as they appear in IDP_Application2a.pdf.
  // The birthplace row reuses the license row's names with a " 1" suffix.
  const PDF = {
    first: "First Name",
    middle: "Middle",
    last: "Last Name",
    email: "Email",
    phone: "Phone",
    birthCity: "Drivers License Number 1",
    birthPlace: "State of Issue 1",
    birthDate: "Expiration Date 1",
    licNumber: "Drivers License Number",
    licState: "State of Issue",
    licExp: "Expiration Date",
    street: "Home Address Street",
    cityStateZip: "CityStateZip",
    foreign: "Foreign address if known",
    departure: "Departure Date from the USA",
    effective: "Permit Effective Date Within 6mo of Application",
    signDate: "Date",
    retName: "Name",
    retStreet: "Address",
    retCity: "City",
    retState: "State",
    retZip: "Zip",
    retCountry: "Country",
  };
  const PERMIT_BOXES = {
    idp: "International Driving Permit",
    iadp: "InterAmerican Driving Permit See Country List",
  };
  const VEHICLE_BOXES = {
    car: " Passenger Car",
    motorcycle: "Motorcycle",
    over7700: "Vehicle Over 7700lbs",
    over8: "Vehicle Over 8 Seat",
    trailer: "Vehicle with Heavy Trailer",
  };

  const STATES = [
    ["AL", "Alabama"], ["AK", "Alaska"], ["AZ", "Arizona"], ["AR", "Arkansas"],
    ["CA", "California"], ["CO", "Colorado"], ["CT", "Connecticut"], ["DE", "Delaware"],
    ["DC", "District of Columbia"], ["FL", "Florida"], ["GA", "Georgia"], ["HI", "Hawaii"],
    ["ID", "Idaho"], ["IL", "Illinois"], ["IN", "Indiana"], ["IA", "Iowa"],
    ["KS", "Kansas"], ["KY", "Kentucky"], ["LA", "Louisiana"], ["ME", "Maine"],
    ["MD", "Maryland"], ["MA", "Massachusetts"], ["MI", "Michigan"], ["MN", "Minnesota"],
    ["MS", "Mississippi"], ["MO", "Missouri"], ["MT", "Montana"], ["NE", "Nebraska"],
    ["NV", "Nevada"], ["NH", "New Hampshire"], ["NJ", "New Jersey"], ["NM", "New Mexico"],
    ["NY", "New York"], ["NC", "North Carolina"], ["ND", "North Dakota"], ["OH", "Ohio"],
    ["OK", "Oklahoma"], ["OR", "Oregon"], ["PA", "Pennsylvania"], ["RI", "Rhode Island"],
    ["SC", "South Carolina"], ["SD", "South Dakota"], ["TN", "Tennessee"], ["TX", "Texas"],
    ["UT", "Utah"], ["VT", "Vermont"], ["VA", "Virginia"], ["WA", "Washington"],
    ["WV", "West Virginia"], ["WI", "Wisconsin"], ["WY", "Wyoming"],
    ["AS", "American Samoa"], ["GU", "Guam"], ["MP", "Northern Mariana Islands"],
    ["PR", "Puerto Rico"], ["VI", "U.S. Virgin Islands"],
  ];

  const form = document.getElementById("idp-form");
  const el = form.elements;
  const statusEl = document.getElementById("status");
  const stamp = document.getElementById("stamp");
  const stepsPanel = document.getElementById("steps");
  const returnSection = document.getElementById("return-section");
  const returnFields = document.getElementById("return-fields");
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

  // ---- Dates (input values are "YYYY-MM-DD", read as local dates) ----

  const pad = (n) => String(n).padStart(2, "0");
  const today = () => {
    const t = new Date();
    return new Date(t.getFullYear(), t.getMonth(), t.getDate());
  };
  const parseDate = (v) => {
    const [y, m, d] = v.split("-").map(Number);
    return new Date(y, m - 1, d);
  };
  const toInputValue = (dt) => `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}`;
  const toFormDate = (v) => {
    const [y, m, d] = v.split("-");
    return `${m}/${d}/${y}`;
  };
  const addMonths = (dt, n) => {
    const out = new Date(dt.getFullYear(), dt.getMonth() + n, dt.getDate());
    // Clamp Aug 31 + 6 months to Feb 28/29, not Mar 3.
    if (out.getDate() !== dt.getDate()) out.setDate(0);
    return out;
  };

  const showDate = (dt) => toFormDate(toInputValue(dt));

  // The application date is the signing date if one is set (never before today), otherwise today.
  // The permit must start on or after it and within 6 months of it.
  const applicationDate = () => {
    const d = el.signDate.value ? parseDate(el.signDate.value) : today();
    return d < today() ? today() : d;
  };
  const latestStart = () => addMonths(applicationDate(), 6);
  const latestBirth = () => addMonths(today(), -12 * 18);

  function syncStartRange() {
    el.effective.min = toInputValue(applicationDate());
    el.effective.max = toInputValue(latestStart());
  }

  // ---- Setup ----

  for (const select of form.querySelectorAll(".state-select")) {
    select.add(new Option("Choose a state", ""));
    for (const [code, name] of STATES) select.add(new Option(name, code));
  }

  el.birthDate.max = toInputValue(latestBirth());
  el.licExp.min = toInputValue(today());
  el.departure.min = toInputValue(today());
  el.signDate.min = toInputValue(today());
  syncStartRange();
  el.signDate.addEventListener("change", syncStartRange);

  // ---- Method switch and return address ----

  const method = () => el.method.value;
  let printMethod = null; // the method the 4 x 6 print was last drawn for

  function syncMethod() {
    const isMail = method() === "mail";
    returnSection.hidden = returnSection.disabled = !isMail;
    const showOther = isMail && !el.sameAddress.checked;
    returnFields.hidden = returnFields.disabled = !showOther;

    document.getElementById("steps-method").textContent = isMail ? "by mail" : "in person";
    for (const node of document.querySelectorAll("[data-method]")) {
      node.hidden = node.dataset.method !== method();
    }
    // The print layout depends on the method; redraw only when it changes.
    if (printMethod !== method()) {
      printMethod = method();
      renderPrint();
    }
  }

  // Start the permit on the departure date unless the user picked another date.
  let effectiveTouched = false;
  el.effective.addEventListener("input", () => { effectiveTouched = el.effective.value !== ""; });
  el.departure.addEventListener("change", () => {
    if (effectiveTouched || !el.departure.value) return;
    const dep = parseDate(el.departure.value);
    el.effective.value = dep >= applicationDate() && dep <= latestStart() ? el.departure.value : "";
  });

  // ---- Validation ----

  const digits = (s) => s.replace(/\D/g, "");

  // Phone number pads have no hyphen, so accept "123456789" as ZIP+4.
  const formatZip = (raw) => (/^\d{9}$/.test(raw) ? `${raw.slice(0, 5)}-${raw.slice(5)}` : raw);

  function formatPhone(raw) {
    let d = digits(raw);
    if (d.length === 11 && d.startsWith("1")) d = d.slice(1);
    return d.length === 10 ? `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}` : raw.trim();
  }

  // Blocking rules, from the application's qualifications and restrictions.
  const RULES = {
    phone: (v) => (v && digits(v).length < 10 ? "Enter a phone number with area code." : ""),
    // Qualification: eighteen years or older.
    birthDate: (v) => (v && parseDate(v) > latestBirth() ? "You must be 18 or older to get an IDP." : ""),
    // Qualification: a valid U.S. license. Restriction: valid only with a current license.
    licExp: (v) => {
      if (!v) return "";
      const exp = parseDate(v);
      if (exp < today()) return "This license has expired. You need a valid license to get an IDP.";
      if (el.effective.value && exp <= parseDate(el.effective.value)) {
        return "Your license expires on or before the permit start date. The permit is only valid with a current license.";
      }
      return "";
    },
    departure: (v) => (v && parseDate(v) < today() ? "Pick today or a later date." : ""),
    // Restriction: must be effective within 6 months of the application date.
    effective: (v) => {
      if (!v) return "";
      const d = parseDate(v);
      if (d < applicationDate()) return `The permit can't start before your application date. Pick ${showDate(applicationDate())} or later.`;
      if (d > latestStart()) return `The permit must start within 6 months of your application date. Pick ${showDate(latestStart())} or earlier.`;
      return "";
    },
    signDate: (v) => (v && parseDate(v) < today() ? "Pick today or a later date." : ""),
  };
  const ruleError = (control) => RULES[control.name]?.(control.value) ?? "";
  const anyVehicle = () => !!form.querySelector('input[name="vehicle"]:checked');

  function validate() {
    for (const name of Object.keys(RULES)) el[name].setCustomValidity(ruleError(el[name]));
    form.querySelector('input[name="vehicle"]').setCustomValidity(anyVehicle() ? "" : "Choose at least one vehicle type.");
    return form.reportValidity();
  }

  // Warnings that do not block the download.
  function setNote(id, text) {
    const note = document.getElementById(id);
    note.textContent = text;
    note.hidden = !text;
  }

  // The signing date is optional: gray while empty, and left off the PDF unless picked.
  const syncSignDateEmpty = () => el.signDate.toggleAttribute("data-empty", !el.signDate.value);

  function syncDateNotes() {
    const date = (control) => (control.value ? parseDate(control.value) : null);
    const exp = date(el.licExp);
    const start = date(el.effective);
    const dep = date(el.departure);
    // Restriction: valid for one year, and only while the license is valid.
    setNote("licExp-note", exp && start && exp > start && exp < addMonths(start, 12)
      ? `Your license expires on ${showDate(exp)}. The permit stops being valid that day, before its full year.`
      : "");
    setNote("effective-note", start && dep && start > dep
      ? "The permit starts after you leave the U.S., so it won't cover the start of your trip."
      : "");
  }

  // Fill a section's ring when all its required answers pass the same checks as submit.
  const vehiclesGroup = document.getElementById("vehicles");
  function syncProgress() {
    for (const section of form.querySelectorAll(".section[data-track]")) {
      // :disabled also covers controls inside a disabled fieldset; the .disabled property does not.
      const controls = [...section.querySelectorAll("input[required], select[required]")].filter((c) => !c.matches(":disabled"));
      let done = controls.every((c) => c.value.trim() !== "" && c.checkValidity() && !ruleError(c));
      if (section.contains(vehiclesGroup)) done = done && anyVehicle();
      section.classList.toggle("is-complete", done);
    }
  }

  // ---- Fill the PDF ----

  function collect() {
    const v = (name) => (el[name]?.value ?? "").trim();
    const fullName = [v("first"), v("middle"), v("last")].filter(Boolean).join(" ");
    const data = {
      text: {
        first: v("first"),
        middle: v("middle"),
        last: v("last"),
        email: v("email"),
        phone: formatPhone(v("phone")),
        birthCity: v("birthCity"),
        birthPlace: v("birthPlace"),
        birthDate: toFormDate(v("birthDate")),
        licNumber: v("licNumber"),
        licState: v("licState"),
        licExp: toFormDate(v("licExp")),
        street: v("street"),
        cityStateZip: `${v("city")}, ${v("state")} ${formatZip(v("zip"))}`,
        foreign: v("foreign"),
        departure: toFormDate(v("departure")),
        effective: toFormDate(v("effective")),
        signDate: v("signDate") ? toFormDate(v("signDate")) : "",
      },
      permit: el.permit.value,
      vehicles: [...form.querySelectorAll('input[name="vehicle"]:checked')].map((c) => c.value),
    };

    // The return label is only for mail applications.
    if (method() === "mail") {
      Object.assign(data.text, el.sameAddress.checked
        ? { retName: fullName, retStreet: v("street"), retCity: v("city"), retState: v("state"), retZip: formatZip(v("zip")), retCountry: "USA" }
        : { retName: v("retName"), retStreet: v("retStreet"), retCity: v("retCity"), retState: v("retState"), retZip: formatZip(v("retZip")), retCountry: v("retCountry") });
    }
    return data;
  }

  async function buildPdf(data) {
    const bytes = Uint8Array.from(atob(window.IDP_PDF_BASE64), (c) => c.charCodeAt(0));
    const pdf = await PDFLib.PDFDocument.load(bytes);
    const pdfForm = pdf.getForm();

    for (const [key, value] of Object.entries(data.text)) {
      if (value) pdfForm.getTextField(PDF[key]).setText(value);
    }
    pdfForm.getCheckBox(PERMIT_BOXES[data.permit]).check();
    for (const vehicle of data.vehicles) pdfForm.getCheckBox(VEHICLE_BOXES[vehicle]).check();

    return pdf.save();
  }

  // ---- Download ----

  let pdfUrl = null;
  let downloaded = false;

  function fileName() {
    const safe = (s) => s.trim().replace(/[^A-Za-z0-9]+/g, "-").replace(/^-|-$/g, "");
    const parts = [safe(el.last.value), safe(el.first.value)].filter(Boolean);
    return `IDP_Application_${parts.join("_") || "filled"}.pdf`;
  }

  // Starts a browser download. Returns the object URL; the caller revokes it.
  function saveBlob(blob, name) {
    const url = URL.createObjectURL(blob);
    const link = Object.assign(document.createElement("a"), { href: url, download: name });
    document.body.append(link);
    link.click();
    link.remove();
    return url;
  }

  function showStamp() {
    stamp.hidden = false;
    stamp.classList.remove("is-down");
    void stamp.offsetWidth; // restart the animation
    stamp.classList.add("is-down");
  }

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!validate()) return;

    const button = document.getElementById("download");
    button.disabled = true;
    statusEl.textContent = "Filling in the application…";
    try {
      const bytes = await buildPdf(collect());
      if (pdfUrl) URL.revokeObjectURL(pdfUrl);
      const name = fileName();
      pdfUrl = saveBlob(new Blob([bytes], { type: "application/pdf" }), name);

      statusEl.innerHTML = "";
      const open = Object.assign(document.createElement("a"), {
        href: pdfUrl, target: "_blank", rel: "noopener", textContent: "Open it to print",
      });
      statusEl.append(`Downloaded ${name}. `, open, ".");
      downloaded = true;
      showStamp();

      if (stepsPanel.getBoundingClientRect().top > window.innerHeight) {
        stepsPanel.scrollIntoView({ behavior: reduceMotion.matches ? "auto" : "smooth", block: "start" });
      }
    } catch (err) {
      const msg = String(err && err.message);
      const bad = msg.match(/WinAnsi cannot encode "(.+?)"/);
      statusEl.textContent = bad
        ? `The PDF can't show the character "${bad[1]}". Replace it with plain letters and try again.`
        : `Could not fill the PDF: ${msg}. Reload the page and try again.`;
    } finally {
      button.disabled = false;
    }
  });

  // An answer changed after download: the saved PDF is out of date.
  function markStale() {
    if (!downloaded) return;
    downloaded = false;
    stamp.hidden = true;
    statusEl.textContent = "You changed an answer. Download the PDF again to include it.";
  }

  // ---- Optional 4 x 6 in. print at 300 dpi ----
  // Both layouts are portrait (4 in. wide, 6 in. tall), so the preview reads well on phones.
  // Photo only: six 2 x 2 in. photos, 2 across and 3 down.
  // By mail with a license image: three 4 x 2 in. bands:
  // two passport photos, then the license front, then the license back.

  const DPI = 300;
  const PHOTO_PX = 2 * DPI;
  const SLOT_NAMES = { photo: "passport photo", front: "license front", back: "license back" };
  const images = { photo: null, front: null, back: null };
  const printCanvas = document.getElementById("print-canvas");
  const printStatus = document.getElementById("print-status");
  const printPreview = document.getElementById("print-preview");
  const printDownload = document.getElementById("print-download");

  function setPrintStatus(text, isWarning) {
    printStatus.textContent = text;
    printStatus.classList.toggle("is-warning", isWarning);
  }

  function loadImage(file) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
      img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("Unreadable image")); };
      img.src = url;
    });
  }

  // The centered square of the image, scaled to size x size.
  function drawSquare(ctx, img, x, y, size) {
    const side = Math.min(img.naturalWidth, img.naturalHeight);
    const sx = (img.naturalWidth - side) / 2;
    const sy = (img.naturalHeight - side) / 2;
    ctx.drawImage(img, sx, sy, side, side, x, y, size, size);
  }

  // The whole image, scaled to fit inside the box without cropping or stretching.
  function drawContained(ctx, img, x, y, w, h, pad) {
    const scale = Math.min((w - 2 * pad) / img.naturalWidth, (h - 2 * pad) / img.naturalHeight);
    const dw = img.naturalWidth * scale;
    const dh = img.naturalHeight * scale;
    ctx.drawImage(img, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
  }

  // Thin gray lines to cut along. Each line is [x1, y1, x2, y2].
  function drawCutLines(ctx, lines) {
    ctx.strokeStyle = "#8f9ba7";
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (const [x1, y1, x2, y2] of lines) {
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
    }
    ctx.stroke();
  }

  const isStacked = () => method() === "mail" && Boolean(images.front || images.back);

  // 4 x 6 in. filled edge to edge with six 2 x 2 in. photos (2 across, 3 down), so there are spares.
  function drawPhotoSheet(ctx) {
    const cols = 2;
    const rows = 3;
    printCanvas.width = cols * PHOTO_PX;
    printCanvas.height = rows * PHOTO_PX;
    ctx.fillStyle = "#fff"; // a transparent PNG would turn black in the JPEG
    ctx.fillRect(0, 0, printCanvas.width, printCanvas.height);
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) drawSquare(ctx, images.photo, c * PHOTO_PX, r * PHOTO_PX, PHOTO_PX);
    }
    const { width, height } = printCanvas;
    drawCutLines(ctx, [
      [PHOTO_PX, 0, PHOTO_PX, height],
      [0, PHOTO_PX, width, PHOTO_PX],
      [0, 2 * PHOTO_PX, width, 2 * PHOTO_PX],
    ]);
  }

  function drawMailSheet(ctx) {
    const band = 2 * DPI;
    printCanvas.width = 4 * DPI;
    printCanvas.height = 6 * DPI;
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, printCanvas.width, printCanvas.height);
    if (images.photo) {
      drawSquare(ctx, images.photo, 0, 0, band);
      drawSquare(ctx, images.photo, band, 0, band);
    }
    if (images.front) drawContained(ctx, images.front, 0, band, printCanvas.width, band, 24);
    if (images.back) drawContained(ctx, images.back, 0, 2 * band, printCanvas.width, band, 24);

    // Cut lines between the photos and between the bands.
    drawCutLines(ctx, [
      [band, 0, band, band],
      [0, band, printCanvas.width, band],
      [0, 2 * band, printCanvas.width, 2 * band],
    ]);
  }

  function renderPrint() {
    const stacked = isStacked();
    if (!images.photo && !stacked) {
      printPreview.hidden = printDownload.hidden = true;
      setPrintStatus("", false);
      return;
    }
    const ctx = printCanvas.getContext("2d");
    ctx.imageSmoothingQuality = "high";
    if (stacked) drawMailSheet(ctx);
    else drawPhotoSheet(ctx);

    printCanvas.setAttribute("aria-label", stacked
      ? "Preview of a 4 by 6 inch print with two passport photos and both sides of the license"
      : "Preview of a 4 by 6 inch print with six 2 by 2 inch photos");
    printPreview.hidden = printDownload.hidden = false;

    const warnings = [];
    if (images.photo) {
      const { naturalWidth: w, naturalHeight: h } = images.photo;
      if (Math.abs(w / h - 1) > 0.02) {
        warnings.push("The passport photo is not square, so its edges were trimmed. Crop it with the State Department tool for the best result.");
      }
      if (Math.min(w, h) < PHOTO_PX) {
        warnings.push(`The passport photo is only ${w} × ${h} pixels, so it may print blurry. Use at least 600 × 600.`);
      }
    }
    // A mailed license copy must show both sides, so one side alone blocks the download.
    const missingSide = stacked ? ["front", "back"].find((k) => !images[k]) : undefined;
    if (missingSide) {
      warnings.push(`Add the ${SLOT_NAMES[missingSide]} too. The license copy needs both sides.`);
    }
    printDownload.disabled = Boolean(missingSide);

    const notes = [...warnings];
    if (stacked && !images.photo) notes.push("Not added yet: passport photo.");
    setPrintStatus(notes.join(" ") || "Check the preview, then download the print.", warnings.length > 0);
  }

  for (const input of document.querySelectorAll('#photos input[type="file"]')) {
    input.addEventListener("change", async () => {
      const slot = input.dataset.slot;
      const file = input.files[0];
      input.value = ""; // lets the user pick the same file again
      if (!file) return;
      try {
        images[slot] = await loadImage(file);
      } catch {
        setPrintStatus(`This browser can't open that file for the ${SLOT_NAMES[slot]}. Save it as a JPEG and upload it again.`, true);
        return;
      }
      const row = input.closest(".upload");
      row.classList.add("is-added");
      row.querySelector(".upload-note").textContent = `Added ${file.name}`;
      row.querySelector(".upload-pick").textContent = "Replace";
      renderPrint();
    });
  }

  // The photo section starts collapsed; a link to it opens it.
  for (const link of document.querySelectorAll('a[href="#photos"]')) {
    link.addEventListener("click", () => { document.getElementById("photos").open = true; });
  }

  // Mark the JPEG as 300 dpi so a home printer prints it at 4 x 6 in.
  function setJpegDpi(bytes, dpi) {
    const isJfif = bytes[2] === 0xff && bytes[3] === 0xe0 && String.fromCharCode(...bytes.subarray(6, 11)) === "JFIF\0";
    if (isJfif) {
      bytes[13] = 1; // density unit: dots per inch
      bytes[14] = bytes[16] = dpi >> 8;
      bytes[15] = bytes[17] = dpi & 0xff;
    }
    return bytes;
  }

  printDownload.addEventListener("click", () => {
    printCanvas.toBlob(async (blob) => {
      if (!blob) {
        setPrintStatus("Could not create the print. Reload the page and try again.", true);
        return;
      }
      const bytes = setJpegDpi(new Uint8Array(await blob.arrayBuffer()), DPI);
      const url = saveBlob(new Blob([bytes], { type: "image/jpeg" }), "IDP_Print_4x6.jpg");
      setTimeout(() => URL.revokeObjectURL(url), 60000);
      setPrintStatus("Downloaded IDP_Print_4x6.jpg. Order it as a 4 × 6 photo print.", false);
    }, "image/jpeg", 0.95);
  });

  // Return (or "Next" on a phone keyboard) moves to the next field instead of submitting.
  const TEXT_FIELDS = 'input:not([type="radio"], [type="checkbox"]), select';
  for (const control of form.querySelectorAll(TEXT_FIELDS)) control.enterKeyHint = "next";
  form.addEventListener("keydown", (event) => {
    const target = event.target;
    if (event.key !== "Enter" || event.isComposing || !target.matches("input") || !target.matches(TEXT_FIELDS)) return;
    event.preventDefault();
    const visible = [...form.querySelectorAll(TEXT_FIELDS)].filter((c) => !c.matches(":disabled") && c.offsetParent !== null);
    (visible[visible.indexOf(target) + 1] ?? document.getElementById("download")).focus();
  });

  // Clear a custom error as soon as the user edits that field. The date rules depend on
  // each other, so also recheck any other field that already shows an error.
  function clearError(target) {
    if (target.name === "vehicle") target = form.querySelector('input[name="vehicle"]');
    target.setCustomValidity?.("");
    for (const name of Object.keys(RULES)) {
      const control = el[name];
      if (control !== target && control.validity.customError) control.setCustomValidity(ruleError(control));
    }
  }

  form.addEventListener("input", (event) => {
    clearError(event.target);
    markStale();
    syncProgress();
    syncDateNotes();
    syncSignDateEmpty();
  });
  form.addEventListener("change", (event) => {
    clearError(event.target);
    syncMethod();
    markStale();
    syncProgress();
    syncDateNotes();
  });

  syncMethod();
  syncProgress();
  syncDateNotes();
  syncSignDateEmpty();
})();
