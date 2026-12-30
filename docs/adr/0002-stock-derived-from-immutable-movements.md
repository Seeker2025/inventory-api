# Stock is derived from immutable Movements

Movements are never changed or deleted, and a Product's Stock is not stored: it is always calculated as its Receipts minus its Write-offs. A mistake is corrected by an opposite Movement. This way the history always explains the Stock, and the two can't disagree. We rejected storing Stock on the Product, which is faster to read but can drift from the history, and editing Movements, which hides what was originally recorded.

The cost is that reading Stock sums the Product's Movements, which is fast enough for one small shop, and that corrections stay visible in the history. A Write-off must check the Stock and be recorded in one write transaction, so that simultaneous Write-offs can't make the Stock negative.
