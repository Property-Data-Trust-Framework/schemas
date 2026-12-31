# Chain and Sale Progress

> **Draft.** Proposed by ViewMyChain (VMC). The OPDA Technical Steering Group has not decided on it yet, so names and rules may change. Still to be agreed: whether a link also shows a broad stage of its sale, who issues the identifiers and keeps the list of links up to date, who may see an earlier fall-through, and how to write a date without a time. On the last two, this page gives VMC's suggestion.

Optional fields under `milestones` and `chain` that show how far a sale has got and where it sits in its chain. Nobody has to use them, no form overlay asks for them, and every field that existed before stays as it was.

Example: [`exampleChainAndSaleProgress.json`](../src/examples/v3/exampleChainAndSaleProgress.json), the middle sale in a chain of three with both ends known. An earlier sale fell through, so its dates are in `previousSales`.

**Checking the data.** Validate these fields without a form overlay. With one, the package checks a section, or a part of it, only for what that form asks, and no form asks for these fields. A plain date, or an address inside a link, can then pass. A claim for one date or one identifier, such as `/milestones/funding/started`, is still checked in full.

## Milestones

Each milestone is an object with dates, like the ones PDTF already has. All seven record something that has happened, so none has an `expected` date. Who recorded a date belongs in the verified claim, not in the milestone.

| Field under `milestones` | Dates | Meaning |
| --- | --- | --- |
| `memorandumOfSaleSent` | `completed` | The estate agent sent the memorandum of sale to the buyer, the seller and their conveyancers |
| `sellersConveyancerInstructed` | `completed` | The seller's conveyancer accepted instructions to act |
| `buyersConveyancerInstructed` | `completed` | The buyer's conveyancer accepted instructions to act |
| `draftContractSent` | `completed` | The seller's conveyancer sent the draft contract pack to the buyer's conveyancer |
| `funding` | `started`, `completed` | The buyer submitted a full mortgage application, and the lender issued the formal offer |
| `fallThrough` | `completed` | The agreed sale collapsed before exchange of contracts |
| `withdrawn` | `completed` | The seller took the property off the market. Applies only while `status` is `Cancelled` |
| `previousSales[]` | | Earlier agreed sales that fell through, oldest first, each with `soldSubjectToContract` and `fallThrough` |

### Dates

Milestones need a date and a time, so `2026-11-03` is refused. When a step is known only to the day, send midnight UTC (`2026-11-03T00:00:00Z`), and read only the date, in UTC (VMC's suggestion). Always give the time zone, because the package does not refuse a time without one.

### Mortgage dates

Give each `funding` date only where the buyer has consented to sharing that date. Consent to share one does not cover the other. If `funding` is missing, no date was shared, and nothing else follows from that. Whether the buyer needs a mortgage is in the offer's `buyerCircumstances.requiresMortgage`.

### When a sale falls through

1. The sale collapses: `fallThrough.completed` gets the date.
2. A new offer is accepted: the old `soldSubjectToContract` and `fallThrough` dates move to a new entry at the end of `previousSales`, `soldSubjectToContract` takes the new date, and `fallThrough` is no longer given.
3. From then on, a `memorandumOfSaleSent`, `buyersConveyancerInstructed`, `draftContractSent`, `funding`, `searches`, `enquiries` or `fallThrough` date on or before the last fall-through in `previousSales` belongs to an earlier sale. Compare the dates only, not the times. The sender does not have to delete these dates, but which of them a new buyer sees is a separate question (see "Who may see an earlier fall-through").
4. Expected dates, such as `completion.expected`, are replaced or left out.

A step of the new sale on the same day as that fall-through is also read as part of the earlier sale.

Give only the two dates in an entry of `previousSales`, and nothing about the earlier buyer. The schema does not refuse other fields there.

If a seller pulls out after accepting an offer, give both `fallThrough` and `withdrawn`. `status` keeps its values: `For sale` when the property is marketed again, `Cancelled` when it is withdrawn.

### Who may see an earlier fall-through

VMC's suggestion: a new buyer sees `fallThrough` and `previousSales` only if the seller agrees, and never sees the mortgage dates of an earlier buyer. A reader who cannot see `previousSales` cannot apply step 3, so leave the older dates out for that reader. The schema cannot enforce this. The terms of use sent with a claim say who may see it.

## Chain

A link is one sale. The next link up is the sale in which this seller is the buyer. The top of the chain is the sale whose seller is not buying, and the bottom is the sale whose buyer is not selling.

| Field under `chain` | Meaning |
| --- | --- |
| `chainId` | A random UUID. Every transaction in the chain uses the same value |
| `thisLink` | The `linkId` of the sale this transaction describes |
| `linksAsOf` | When the list was last known to be right |
| `links[]` | One entry for each sale in the chain that is known |
| `links[].linkId` | A random UUID for the sale. The only field that every entry must have |
| `links[].transactionId` | The PDTF transaction for that sale, where there is one. It gives no access by itself |
| `links[].buyingFrom[]` | The `linkId` of the next link or links up |
| `links[].isTopOfChain` | `true`: confirmed that this seller is not buying. `false`: they are, or want to, and that sale is not in the list. Absent: not known, or `buyingFrom` already shows it |
| `links[].isBottomOfChain` | `true`: confirmed that this buyer is not selling. `false`: they are, or want to, and that sale is not in the list. Absent: not known, no buyer yet, or another link's `buyingFrom` already shows it |

Two sales that buy from the same link, or one sale that buys from two, show a split chain.

### No names or addresses of other households

An entry in `links` has no field for a name, an address or a UPRN, and any field that is not in the table is refused when the data is validated without a form overlay. `chainId` and `linkId` must be random, never made from an address, a UPRN or a name. The schema does not check the format of a `transactionId`, so never put a name, an address or a UPRN there.

### Rules that the schema does not check

- Where `links` is given, give `chainId`, `thisLink` and `linksAsOf` too.
- All entries belong to the same chain.
- `thisLink` is the `linkId` of one entry in the list.
- A `linkId` is not repeated.
- `buyingFrom` names only links in the list.
- A link with `buyingFrom` is not the top of the chain, so it never has `isTopOfChain: true`. It has `false` only in the case the table gives.
- A link that another link buys from is not the bottom of the chain, so it never has `isBottomOfChain: true`. It has `false` only in the case the table gives.
- Links do not form a loop.

Leave out a list that would be empty. The schema refuses an empty `links` or `buyingFrom`. Upper and lower case are the same in a UUID, so ignore case when you compare two of them.

### Are both ends known?

If the list follows the rules above, yes when all of these are true:

- every link has `buyingFrom` or has `isTopOfChain: true`
- every link is named in another link's `buyingFrom` or has `isBottomOfChain: true`
- no link has `isTopOfChain: false` or `isBottomOfChain: false`

### `onwardPurchase`, `buyersSale` and `otherPropertyInChain`

All three stay as they are. `otherPropertyInChain` is the seller's own answer on the property forms. Where `links` is given, it is the one that describes the chain, and a sender who uses it can leave household details out of `onwardPurchase` and `buyersSale`.
