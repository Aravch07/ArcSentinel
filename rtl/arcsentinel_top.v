`include "settings.vh"
module arcsentinel_top #(
    parameter CYCLES_PER_SAMPLE = 10_000_000,
    parameter MEMORY_FILE = "replay.mem"
)(
    input wire clk, btnC,
    input wire [1:0] sw,
    output wire [6:0] led,
    output wire [6:0] seg,
    output wire [3:0] an,
    output wire dp
);
    (* ASYNC_REG = "TRUE" *) reg [1:0] reset_sync = 2'b11;
    (* ASYNC_REG = "TRUE" *) reg [1:0] select_meta = 0, select_sync = 0;
    reg [1:0] capture = 0;
    wire reset = reset_sync[1];
    wire signed [15:0] sample;
    wire valid, done, baseline, trip;
    wire [1:0] state;
    reg baseline_seen = 0, trip_seen = 0;

    always @(posedge clk) begin
        reset_sync <= {reset_sync[0], btnC};
        select_meta <= sw;
        select_sync <= select_meta;
        if (reset)
            capture <= select_sync;
        baseline_seen <= !reset && (baseline_seen || baseline);
        trip_seen <= !reset && (trip_seen || trip);
    end

    sample_input #(
        .CAPTURE_SIZE(`ARC_CAPTURE_SIZE),
        .CYCLES_PER_SAMPLE(CYCLES_PER_SAMPLE),
        .MEMORY_FILE(MEMORY_FILE)
    ) replay (
        .clk(clk), .reset(reset), .capture(capture),
        .sample(sample), .valid(valid), .done(done)
    );

    arc_detector #(
        .THRESHOLD(`ARC_THRESHOLD), .WINDOW(`ARC_WINDOW), .REQUIRED(`ARC_REQUIRED)
    ) detector (
        .clk(clk), .reset(reset), .valid(valid), .sample(sample),
        .state(state), .baseline(baseline), .trip(trip)
    );

    assign led = {done, trip_seen, baseline_seen, (4'b0001 << state)};
    display_controller display (.state(state), .seg(seg), .an(an), .dp(dp));
endmodule
