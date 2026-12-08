## Alpha 0.1.14 maintenance
- Initial checkpoint preserves the verified backup and playlist cache fixes.
- A: Journal records are inspected separately and replayed by session event count against the committed fixture. Unresolved bytes remain available for download. Journal ordering, conflicting sequence numbers, decision idempotence and bracket progression tests passed. Archive validation and independent replacement follow in B.
