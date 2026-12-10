# fix-hourly-repack-churn

Fix the hourly repack churn: scan GetItem-error branch re-identifies published items (streams wiped, sweep repacks hourly); no busy_timeout on the store (SQLITE_BUSY family); no drain-time duplicate absorption in the enrich pack queue
