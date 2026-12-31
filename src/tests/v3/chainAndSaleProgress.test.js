const {
  getTransactionSchema,
  getValidator,
  isPathValid,
  validateVerifiedClaims,
} = require("../../../index.js");
const example = require("../../examples/v3/exampleChainAndSaleProgress.json");
const exampleVouch = require("../../examples/v3/exampleVouch.json");

const schemaId =
  "https://trust.propdata.org.uk/schemas/v3/pdtf-transaction.json";

const DATE = "2026-11-03T00:00:00Z";
const PLAIN_DATE = "2026-11-03";
const A = "3f0c2f5e-8d1b-4c1e-9a55-0b7f2d6c91e4";
const B = "b81f7a02-6c3d-4e8f-8b0a-5d2e9c47f136";
const C = "0e94d6b7-2a5f-47c0-b3e8-71fa6c08d925";

const validate = (data) => {
  const validator = getValidator(schemaId);
  const valid = validator({
    transactionId: "123e4567-e89b-12d3-a456-426614174000",
    ...data,
  });
  return { valid, errors: valid ? [] : validator.errors };
};

const accepts = (data) =>
  expect(validate(data)).toEqual({ valid: true, errors: [] });

// Refused, and for the expected reason at the expected place
const refuses = (data, keyword, instancePath) => {
  const result = validate(data);
  expect(result.valid).toBe(false);
  expect(result.errors.map((e) => [e.keyword, e.instancePath])).toContainEqual([
    keyword,
    instancePath,
  ]);
};

const links = (list) => ({ chain: { links: list } });
const milestones = (data) => ({ milestones: data });

describe("Chain and sale progress (proposed by VMC)", () => {
  const base = getTransactionSchema(schemaId).properties;

  test("the example is accepted", () => {
    accepts(example);
  });

  describe("Fields that existed before", () => {
    test.each([
      ["listed", ["expected", "completed"]],
      ["legalForms", ["started", "completed"]],
      ["soldSubjectToContract", ["completed"]],
      ["searches", ["started", "expected", "completed"]],
      ["enquiries", ["started", "completed"]],
      ["exchangeOfContracts", ["expected", "completed"]],
      ["completion", ["started", "expected", "completed"]],
    ])("milestones.%s keeps its dates", (step, dates) => {
      dates.forEach((date) => {
        accepts(milestones({ [step]: { [date]: DATE } }));
        refuses(
          milestones({ [step]: { [date]: PLAIN_DATE } }),
          "format",
          `/milestones/${step}/${date}`,
        );
      });
    });

    test("chain.onwardPurchase keeps its fields, all optional", () => {
      const { items } = base.chain.properties.onwardPurchase;
      expect(Object.keys(items.properties)).toEqual(
        expect.arrayContaining([
          "transactionId",
          "externalIds",
          "address",
          "uprn",
          "sellingAgent",
        ]),
      );
      expect(items.required).toBeUndefined();
      accepts({
        chain: { onwardPurchase: [{ transactionId: "any text", uprn: 1 }] },
      });
      refuses(
        { chain: { onwardPurchase: [{ uprn: "1" }] } },
        "type",
        "/chain/onwardPurchase/0/uprn",
      );
    });

    test("chain.buyersSale is still there", () => {
      // Written outside properties today, so it is not checked. Either place is fine here
      const { buyersSale } = { ...base.chain, ...base.chain.properties };
      expect(buyersSale.items.properties).toHaveProperty("sellingAgent");
    });

    test("nothing new is required", () => {
      accepts({ milestones: {}, chain: {} });
      expect(base.milestones.required).toBeUndefined();
      expect(base.chain.required).toBeUndefined();
    });
  });

  describe("Milestones", () => {
    const steps = [
      ["memorandumOfSaleSent", "completed"],
      ["sellersConveyancerInstructed", "completed"],
      ["buyersConveyancerInstructed", "completed"],
      ["draftContractSent", "completed"],
      ["funding", "started"],
      ["funding", "completed"],
      ["fallThrough", "completed"],
      ["withdrawn", "completed"],
    ];

    test.each(steps)("%s.%s takes a date and time", (step, date) => {
      accepts(milestones({ [step]: { [date]: DATE } }));
      refuses(
        milestones({ [step]: { [date]: PLAIN_DATE } }),
        "format",
        `/milestones/${step}/${date}`,
      );
      refuses(
        milestones({ [step]: PLAIN_DATE }),
        "type",
        `/milestones/${step}`,
      );
    });

    test.each(steps)("a claim can name %s.%s", (step, date) => {
      expect(isPathValid(`/milestones/${step}/${date}`, schemaId)).toBe(true);
    });

    test("the new steps have no expected date", () => {
      steps.forEach(([step]) =>
        expect(
          base.milestones.properties[step].properties.expected,
        ).toBeUndefined(),
      );
    });

    test.each(["soldSubjectToContract", "fallThrough"])(
      "previousSales is a list, and its %s date needs a time too",
      (step) => {
        const sale = { [step]: { completed: DATE } };
        accepts(milestones({ previousSales: [sale, sale] }));
        refuses(
          milestones({ previousSales: sale }),
          "type",
          "/milestones/previousSales",
        );
        refuses(
          milestones({
            previousSales: [{ [step]: { completed: PLAIN_DATE } }],
          }),
          "format",
          `/milestones/previousSales/0/${step}/completed`,
        );
      },
    );
  });

  describe("Chain", () => {
    test("a link needs a linkId and nothing else", () => {
      accepts(links([{ linkId: A }]));
      refuses(links([{ isTopOfChain: true }]), "required", "/chain/links/0");
    });

    test("a link has these five fields only", () => {
      const { items } = base.chain.properties.links;
      const names = [
        "linkId",
        "transactionId",
        "buyingFrom",
        "isTopOfChain",
        "isBottomOfChain",
      ];
      expect(Object.keys(items.properties)).toEqual(names);
      expect(items.propertyNames.enum).toEqual(names);
    });

    test.each([
      ["a name", { name: "A Seller" }],
      ["an address", { address: { line1: "1 Example Street" } }],
      ["a UPRN", { uprn: 1 }],
      ["a stage", { stage: "Sold subject to contract" }],
    ])("a link refuses a field for %s", (_, extra) => {
      refuses(
        links([{ linkId: A, ...extra }]),
        "propertyNames",
        "/chain/links/0",
      );
    });

    test.each([
      ["chainId", (id) => ({ chainId: id }), "/chain/chainId"],
      ["thisLink", (id) => ({ thisLink: id }), "/chain/thisLink"],
      [
        "linkId",
        (id) => ({ links: [{ linkId: id }] }),
        "/chain/links/0/linkId",
      ],
      [
        "buyingFrom",
        (id) => ({ links: [{ linkId: A, buyingFrom: [id] }] }),
        "/chain/links/0/buyingFrom/0",
      ],
    ])("%s takes a UUID only", (_, chain, path) => {
      accepts({ chain: chain(B) });
      [
        "100012345678",
        "1 Example Street",
        `${B} 1 Example Street`,
        `1 Example Street ${B}`,
      ].forEach((text) => refuses({ chain: chain(text) }, "pattern", path));
      refuses({ chain: chain(1) }, "type", path);
    });

    test("transactionId takes any text, as it does elsewhere in PDTF", () => {
      accepts(links([{ linkId: A, transactionId: "LnRdGiBUkLbnuNJ89p4CEj" }]));
      refuses(
        links([{ linkId: A, transactionId: 1 }]),
        "type",
        "/chain/links/0/transactionId",
      );
    });

    test("linksAsOf needs a time", () => {
      accepts({ chain: { linksAsOf: DATE } });
      refuses(
        { chain: { linksAsOf: PLAIN_DATE } },
        "format",
        "/chain/linksAsOf",
      );
    });

    test("a chain can split", () => {
      accepts(
        links([
          { linkId: A },
          { linkId: B, buyingFrom: [A] },
          { linkId: C, buyingFrom: [A] },
        ]),
      );
      accepts(
        links([
          { linkId: A },
          { linkId: B },
          { linkId: C, buyingFrom: [A, B] },
        ]),
      );
      refuses(
        links([{ linkId: A, buyingFrom: B }]),
        "type",
        "/chain/links/0/buyingFrom",
      );
    });

    test.each(["isTopOfChain", "isBottomOfChain"])(
      "%s is true, false or left out",
      (end) => {
        accepts(
          links([
            { linkId: A, [end]: true },
            { linkId: B, [end]: false },
            { linkId: C },
          ]),
        );
        refuses(
          links([{ linkId: A, [end]: "Yes" }]),
          "type",
          `/chain/links/0/${end}`,
        );
      },
    );

    test("an empty list is left out, not sent", () => {
      refuses(links([]), "minItems", "/chain/links");
      refuses(
        links([{ linkId: A, buyingFrom: [] }]),
        "minItems",
        "/chain/links/0/buyingFrom",
      );
    });
  });

  // With a form overlay the package drops the fields that the form does not ask.
  // Whatever is left must not refuse valid data (as additionalProperties: false would)
  describe.each([
    [undefined],
    [["baspiV5"]],
    [["ta6ed6"]],
    [["nts2023", "oc"]],
  ])("Verified claims with overlays %p", (overlays) => {
    const claimErrors = (claims) =>
      validateVerifiedClaims([{ ...exampleVouch, claims }], schemaId, overlays);
    const keywords = (claims) =>
      claimErrors(claims).map((error) => error.keyword);

    test("valid claims are accepted", () => {
      expect(
        claimErrors({
          "/chain": example.chain,
          "/chain/chainId": example.chain.chainId,
          "/chain/links": example.chain.links,
          "/chain/links/0": example.chain.links[0],
          "/milestones": example.milestones,
          "/milestones/previousSales": example.milestones.previousSales,
          "/milestones/memorandumOfSaleSent/completed": DATE,
        }),
      ).toEqual([]);
    });

    test("a link with an address is refused", () => {
      const claims = { "/chain/links": [{ linkId: A, address: {} }] };
      expect(keywords(claims)).toContain("propertyNames");
    });

    test("a date without a time is refused", () => {
      const claims = { "/milestones/fallThrough/completed": PLAIN_DATE };
      expect(keywords(claims)).toContain("format");
    });
  });

  // The schema cannot check these rules, so this keeps the example in line with
  // docs/chain-and-sale-progress.md
  describe("The example follows the documented rules", () => {
    const { chain } = example;
    const ids = chain.links.map((link) => link.linkId);
    const boughtFrom = chain.links.flatMap((link) => link.buyingFrom || []);

    test("the list is complete and consistent", () => {
      expect(chain.chainId).toBeDefined();
      expect(chain.linksAsOf).toBeDefined();
      expect(ids).toContain(chain.thisLink);
      expect(new Set(ids).size).toBe(ids.length);
      expect(ids).toEqual(expect.arrayContaining(boughtFrom));
    });

    test("the links do not form a loop", () => {
      const goUp = (id, seen) => {
        expect(seen).not.toContain(id);
        const link = chain.links.find(({ linkId }) => linkId === id);
        (link.buyingFrom || []).forEach((next) => goUp(next, [...seen, id]));
      };
      ids.forEach((id) => goUp(id, []));
    });

    test("both ends of the chain are known", () => {
      chain.links.forEach((link) => {
        expect(link.isTopOfChain).toBe(link.buyingFrom ? undefined : true);
        expect(link.isBottomOfChain).toBe(
          boughtFrom.includes(link.linkId) ? undefined : true,
        );
      });
    });
  });
});
