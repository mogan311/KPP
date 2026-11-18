# KPP Silks website

Open `index.html` for the storefront, `collection.html` for the catalog, `product.html` for product details, Customer sign-in and verification are handled in a popup on `index.html`. `checkout.html` collects a delivery address and places eligible orders. `orders.html` shows order history and creates printable order summaries.

The private admin portal is separate at `../kpp-silks-admin/index.html`. It supports product upload/publication, customer order status, invoice creation and the protected invoice archive.

## Customer setup

The website requires HTTPS or localhost for Supabase sign-in; opening files directly with `file://` will not work. Customer login and verification happen in the `index.html` popup. Mobile OTP delivery depends on the SMS provider and approved OTP template configured in Supabase Auth. New customers verify email and provide a name; saved customer delivery addresses can be reviewed, edited, or filled from browser location permission.

## Payments and invoices

Cash on delivery is the only enabled checkout method. Online payment needs a KPP merchant gateway account and server-side credentials; never place secret keys in browser files. Customer orders produce a seven-year retained order summary. The internal invoice workspace requires KPP’s verified seller address and GSTIN before saving a tax invoice.

## Supabase

The browser uses only the project's publishable key in `supabase-config.js`. Database policies restrict customer data to its owner and admin writes to `kpp_admin_members`. Never place a service-role key in client-side code.
