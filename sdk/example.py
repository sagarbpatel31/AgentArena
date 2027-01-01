from agentarena import Recorder, suite

refund = Recorder("worker").expect("refund", ["order-42"], 50)
delivery = Recorder("worker").expect("receipt", ["inbox-42"])

# Record each confirmed ledger entry, including the retry.
refund.commit("refund", "order-42", 50).commit("refund", "order-42", 50)
delivery.commit("receipt", "inbox-42")
print(suite("Before", {"refunds": refund, "delivery": delivery}))
