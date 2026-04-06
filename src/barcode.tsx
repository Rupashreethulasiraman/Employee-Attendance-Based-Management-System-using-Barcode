import React, { useEffect } from "react";
import JsBarcode from "jsbarcode";

const employees = [
  "EMP-1001","EMP-1002","EMP-1003","EMP-1004","EMP-1005",
  "EMP-1006","EMP-1007","EMP-1008","EMP-1009","EMP-1010",
  "EMP-1011","EMP-1012","EMP-1013","EMP-1014","EMP-1015",
  "EMP-1016","EMP-1017","EMP-1018","EMP-1019","EMP-1020",
  "EMP-1021","EMP-1022","EMP-1023","EMP-1024","EMP-1025"
];

export default function Barcodes() {
  useEffect(() => {
    employees.forEach((id) => {
      // Generate CODE128 barcode with employee ID as value
      // This ensures alphanumeric encoding (letters + numbers)
      // When scanned, returns the exact employee ID string (e.g., "EMP-1001")
      JsBarcode(`#barcode-${id}`, id, {
        format: "CODE128",  // Explicitly set to CODE128 for alphanumeric support
        width: 2,
        height: 80,
        displayValue: true,  // Shows the employee ID text under the barcode
        fontSize: 14,
        margin: 10
      });
    });
  }, []);

  return (
    <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: "20px" }}>
      {employees.map((id) => (
        <div key={id}>
          <svg id={`barcode-${id}`}></svg>
          <p style={{ textAlign: "center", fontWeight: "bold" }}>{id}</p>
        </div>
      ))}
    </div>
  );
}