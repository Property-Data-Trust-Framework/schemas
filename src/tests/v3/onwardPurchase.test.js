const {
  getTransactionSchema,
  getSubschema,
  getSubschemaValidator,
  isPathValid,
  extensionOverlays,
  overlaysMap,
} = require("../../../index.js");
const ta6ed6 = require("../../schemas/v3/overlays/ta6ed6.json");

const schemaId =
  "https://trust.propdata.org.uk/schemas/v3/pdtf-transaction.json";
const path = "/propertyPack/completionAndMoving/otherPropertyInChain";

const TA6 = ["ta6ed6"];
const TA6_AND_ONWARD = ["ta6ed6", "op"];

const validate = (data, overlays) => {
  const validator = getSubschemaValidator(path, schemaId, overlays);
  const valid = validator(data);
  return { valid, errors: valid ? [] : validator.errors };
};

const missing = (result) =>
  result.errors
    .filter((error) => error.keyword === "required")
    .map((error) => error.params.missingProperty);

const address = { line1: "1 Example Street", postcode: "AB1 2CD" };

describe("Onward purchase questions after TA6 13.1 (op extension, proposed by VMC)", () => {
  describe("TA6 6th edition on its own stays as printed", () => {
    test("the ta6ed6 overlay has no onward purchase marker or field", () => {
      const overlay = JSON.stringify(ta6ed6);
      expect(overlay).not.toContain("vmcRef");
      expect(overlay).not.toContain("onwardOfferAccepted");
    });

    test("13.1 needs a Yes or No and nothing else", () => {
      expect(validate({ yesNo: "Yes" }, TA6).valid).toBe(true);
      expect(validate({ yesNo: "No" }, TA6).valid).toBe(true);
    });

    test("the questions are out of scope for the form", () => {
      const yes = getSubschema(path, schemaId, TA6).oneOf[1];
      expect(Object.keys(yes.properties)).toEqual(["yesNo"]);
    });
  });

  describe("TA6 6th edition with the op extension", () => {
    test("each question carries its reference", () => {
      const yes = getTransactionSchema(schemaId, TA6_AND_ONWARD).properties
        .propertyPack.properties.completionAndMoving.properties
        .otherPropertyInChain.oneOf[1].properties;
      const offerAccepted = yes.onwardOfferAccepted.oneOf[1].properties;

      expect(yes.onwardOfferAccepted.vmcRef).toBe("13.1.1");
      expect(yes.dependentPropertyAddress.vmcRef).toBe("13.1.1.1");
      expect(offerAccepted.onwardSellingAgent.vmcRef).toBe("13.1.1.2");
      expect(offerAccepted.propertyDependencyBuildType.vmcRef).toBe("13.1.1.3");
    });

    test("13.1 itself keeps its TA6 reference and wording", () => {
      const node = getSubschema(path, schemaId, TA6_AND_ONWARD);
      expect(node.ta6ed6Ref).toBe("13.1");
      expect(node.title).toBe(getSubschema(path, schemaId, TA6).title);
    });

    test("No to 13.1 asks nothing further", () => {
      expect(validate({ yesNo: "No" }, TA6_AND_ONWARD).valid).toBe(true);
    });

    test("Yes to 13.1 asks whether an offer has been accepted", () => {
      const result = validate({ yesNo: "Yes" }, TA6_AND_ONWARD);
      expect(result.valid).toBe(false);
      expect(missing(result)).toEqual(["onwardOfferAccepted"]);
    });

    test("no accepted offer is a complete answer", () => {
      const data = { yesNo: "Yes", onwardOfferAccepted: { yesNo: "No" } };
      expect(validate(data, TA6_AND_ONWARD).valid).toBe(true);
    });

    test("an accepted offer needs the build type", () => {
      const data = { yesNo: "Yes", onwardOfferAccepted: { yesNo: "Yes" } };
      const result = validate(data, TA6_AND_ONWARD);
      expect(result.valid).toBe(false);
      expect(missing(result)).toEqual(["propertyDependencyBuildType"]);
    });

    test("a full answer is valid", () => {
      const data = {
        yesNo: "Yes",
        dependentPropertyAddress: { ...address, uprn: 123456789012 },
        onwardOfferAccepted: {
          yesNo: "Yes",
          onwardSellingAgent: "Example Estate Agents",
          propertyDependencyBuildType: "Existing Residential",
        },
      };
      expect(validate(data, TA6_AND_ONWARD)).toEqual({
        valid: true,
        errors: [],
      });
    });

    test("the agent and the UPRN are optional", () => {
      const data = {
        yesNo: "Yes",
        dependentPropertyAddress: address,
        onwardOfferAccepted: {
          yesNo: "Yes",
          propertyDependencyBuildType: "New Build",
        },
      };
      expect(validate(data, TA6_AND_ONWARD).valid).toBe(true);
    });

    test("a new build can be given without a postcode", () => {
      const data = {
        yesNo: "Yes",
        dependentPropertyAddress: { line1: "Plot 12, Example Meadows" },
        onwardOfferAccepted: {
          yesNo: "Yes",
          propertyDependencyBuildType: "New Build",
        },
      };
      expect(validate(data, TA6_AND_ONWARD)).toEqual({
        valid: true,
        errors: [],
      });
    });

    test("an address needs line 1, and the UPRN is a number", () => {
      const withAddress = (dependentPropertyAddress) =>
        validate(
          {
            yesNo: "Yes",
            dependentPropertyAddress,
            onwardOfferAccepted: { yesNo: "No" },
          },
          TA6_AND_ONWARD,
        );
      expect(missing(withAddress({ postcode: "AB1 2CD" }))).toEqual(["line1"]);
      expect(withAddress({ ...address, uprn: "123456789012" }).valid).toBe(
        false,
      );
    });

    test("only the two build types are accepted", () => {
      const data = {
        yesNo: "Yes",
        onwardOfferAccepted: {
          yesNo: "Yes",
          propertyDependencyBuildType: "Houseboat",
        },
      };
      expect(validate(data, TA6_AND_ONWARD).valid).toBe(false);
    });
  });

  describe("Existing data and other forms", () => {
    const baspiAnswer = {
      yesNo: "Yes",
      propertyDependencyType: "Purchase",
      dependentPropertyAddress: address,
    };

    test("a BASPI answer is still valid against the core schema and BASPI", () => {
      expect(validate(baspiAnswer, undefined).valid).toBe(true);
      expect(validate(baspiAnswer, ["baspiV4"]).valid).toBe(true);
      expect(validate(baspiAnswer, ["baspiV5"]).valid).toBe(true);
    });

    test("BASPI still needs a postcode", () => {
      const data = {
        ...baspiAnswer,
        dependentPropertyAddress: { line1: "Plot 12, Example Meadows" },
      };
      ["baspiV4", "baspiV5"].forEach((overlay) => {
        expect(missing(validate(data, [overlay]))).toContain("postcode");
      });
    });

    test("the address given on BASPI also answers 13.1.1.1", () => {
      const data = {
        ...baspiAnswer,
        onwardOfferAccepted: {
          yesNo: "Yes",
          propertyDependencyBuildType: "Existing Residential",
        },
      };
      expect(validate(data, [...TA6_AND_ONWARD, "baspiV5"]).valid).toBe(true);
    });

    test("the forms that share 13.1 do not ask the new questions", () => {
      ["baspiV4", "baspiV5", "ta6ed4", "nts2025", "piqV3", "rdsV333"].forEach(
        (overlay) => {
          const form = JSON.stringify(overlaysMap[schemaId][overlay]);
          expect(form).toContain("otherPropertyInChain");
          expect(form).not.toContain("onwardOfferAccepted");
        },
      );
    });

    test("the core schema carries the fields but not the marker", () => {
      expect(isPathValid(`${path}/onwardOfferAccepted`, schemaId)).toBe(true);
      expect(
        JSON.stringify(getTransactionSchema(schemaId)),
      ).not.toContain("vmcRef");
    });

    test("the extension says whose proposal it is", () => {
      expect(extensionOverlays.op.$comment).toContain("ViewMyChain (VMC)");
      expect(extensionOverlays.op.$comment).toContain("not on the printed form");
    });
  });
});
