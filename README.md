# IDP application helper

A static web page that fills out AAA's International Driving Permit (IDP) application. Answer the questions, then download the application as a filled PDF, ready to print and sign.

All work happens in the browser. The page sends no answers and no photos to a server.

This project is not made by AAA.

## Features

- Fills AAA's application PDF (`IDP_Application2a.pdf`) from a short form.
- Supports the two ways to apply: in person at a AAA branch, or by mail. The mail option also fills the return address label.
- Checks the application rules before the download:
  - The applicant must be 18 or older.
  - The license must be valid on the permit start date.
  - The permit must start within 6 months of the application date.
- Shows the next steps for the selected way to apply.
- Optional: makes a 4 × 6 in. photo print (300 dpi JPEG) to order at a pharmacy or photo kiosk.
  - In person: six 2 × 2 in. passport photos.
  - By mail: two passport photos plus the front and back of the license.

## Usage

Open `index.html` in a browser. A server and a build step are not necessary. The page also works from disk (`file://`).

To serve it locally instead:

```sh
python3 -m http.server 8000
```

## Files

| File | Purpose |
| --- | --- |
| `index.html` | The form, the photo section, and the next steps. |
| `app.js` | Validation, PDF filling, and the 4 × 6 print. |
| `style.css` | Styles. |
| `IDP_Application2a.pdf` | The blank AAA application. |
| `pdf-data.js` | The blank application as base64. Generated, do not edit. |
| `build-pdf-data.sh` | Rebuilds `pdf-data.js` from the PDF. |
| `vendor/pdf-lib.min.js` | [pdf-lib](https://pdf-lib.js.org), used to fill the PDF form fields. |

## Updating the application PDF

When AAA publishes a new application:

1. Replace `IDP_Application2a.pdf` with the new file. Keep the file name, or change `pdf` in `build-pdf-data.sh`.
2. Run the build script:

   ```sh
   ./build-pdf-data.sh
   ```

3. If the PDF field names changed, update the `PDF`, `PERMIT_BOXES`, and `VEHICLE_BOXES` maps at the top of `app.js`.
4. Update the fee, the steps, and the application date in `index.html` if they changed.

The page loads the PDF as a script because browsers block `fetch()` of a local file on `file://`.

## Sources

Requirements are from [AAA's IDP page](https://www.aaa.com/vacation/idpf.html#HowToApply) and the application updated June 2026.

## Third-party licenses

pdf-lib is MIT licensed. See `vendor/pdf-lib.LICENSE.md`.
