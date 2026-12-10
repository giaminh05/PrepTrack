# Phone label print calibration

## Find the printer

**Print label** opens the phone's system print sheet. The owner's iPhone reached this sheet and displayed “No AirPrint Printers Found.” The machine sticker lists USB, Ethernet and ZPL. Confirm the exact model and its supported print services.

1. Trace the printer's active connection. Check whether the printer uses Ethernet on the store network or USB to a host, and whether Chowbus POS can still print its normal labels.
2. For an Ethernet printer, put the iPhone on the same local store network and retry discovery. Run the corresponding test in Chrome on the store Android and record what its print service detects. [Apple AirPrint setup](https://support.apple.com/en-us/102895)
3. If system printing remains unavailable, confirm printer and media compatibility before evaluating a supported Android print service or an in-store ZPL adapter. Choose the print path before changing the label layout. [Chowbus label printer manual](https://intercom.help/chowbus-pos/en/articles/11959118-label-printer-user-manual)

## Print one synthetic label

Open the label preview from a synthetic jar. The browser stylesheet requests one 2.25 × 1.25 inch page. Confirm that the selected print service offers matching media. Check the actual media width, height, and usable edge margins before confirming the profile.

Record the phone OS version, printer make/model or DPI if available, selected print service, size setting, and actual result in the pilot notes. Use **Print label** for one synthetic jar. Measure the physical output and check the Vietnamese characters in the maker name, the quantity, both dates, and the jar reference. Confirm a reprint preserves the saved data and creates no inventory movement.
