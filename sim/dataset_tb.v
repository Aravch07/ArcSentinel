`timescale 1ns/1ps
`include "settings.vh"
module dataset_tb;
    reg clk = 0;
    always #5 clk = !clk;
    reg reset = 1, valid = 0;
    reg signed [15:0] sample = 0;
    wire [1:0] state;
    wire baseline, trip;
    integer vectors, fields, reset_row, expected_state, expected_baseline;
    integer tested = 0, captures = 0;

    arc_detector #(
        .THRESHOLD(`ARC_THRESHOLD), .WINDOW(`ARC_WINDOW), .REQUIRED(`ARC_REQUIRED)
    ) dut (.clk(clk), .reset(reset), .valid(valid), .sample(sample),
           .state(state), .baseline(baseline), .trip(trip));

    initial begin
        vectors = $fopen("results/test_vectors.txt", "r");
        if (!vectors) $fatal(1, "Could not open test vectors");
        @(negedge clk);
        fields = $fscanf(vectors, "%d %h %d %d", reset_row, sample, expected_state, expected_baseline);
        while (fields == 4) begin
            reset = reset_row != 0;
            valid = !reset;
            @(posedge clk);
            #1;
            if (state !== expected_state[1:0] || baseline !== expected_baseline[0]
                || trip !== (expected_state == 3))
                $fatal(1, "Mismatch at sample %0d, capture %0d", tested, captures);
            if (reset) captures = captures + 1;
            else tested = tested + 1;
            @(negedge clk);
            fields = $fscanf(vectors, "%d %h %d %d", reset_row, sample, expected_state, expected_baseline);
        end
        if (!$feof(vectors) || tested == 0 || captures == 0) $fatal(1, "Invalid vectors");
        $fclose(vectors);
        $display("PASS: RTL matched Python on %0d samples across %0d held-out recordings", tested, captures);
        $finish;
    end
endmodule
