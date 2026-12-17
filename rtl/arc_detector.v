module arc_detector #(
    parameter WIDTH = 16,
    parameter THRESHOLD = 120,
    parameter WINDOW = 16,
    parameter REQUIRED = 8
)(
    input wire clk, reset, valid,
    input wire signed [WIDTH-1:0] sample,
    output reg [1:0] state,
    output reg baseline,
    output wire trip
);
    localparam NORMAL = 2'd0, SWITCHING = 2'd1, SUSPICIOUS = 2'd2, ARC = 2'd3;
    localparam COUNT_WIDTH = $clog2(WINDOW + 1);
    localparam [WIDTH:0] CHANGE_LIMIT = THRESHOLD;
    localparam [COUNT_WIDTH-1:0] HIT_LIMIT = REQUIRED;

    reg signed [WIDTH-1:0] previous;
    reg have_previous;
    reg event_confirmed;
    wire signed [WIDTH:0] delta =
        {sample[WIDTH-1], sample} - {previous[WIDTH-1], previous};
    wire [WIDTH:0] magnitude = delta[WIDTH] ? -delta : delta;
    wire hit = have_previous && magnitude >= CHANGE_LIMIT;

    reg [WINDOW-1:0] history;
    reg [COUNT_WIDTH-1:0] count;
    wire [COUNT_WIDTH-1:0] next_count =
        count - history[WINDOW-1] + hit;

    assign trip = state == ARC;

    always @(posedge clk) begin
        if (reset) begin
            previous <= 0;
            have_previous <= 0;
            event_confirmed <= 0;
            history <= 0;
            count <= 0;
            state <= NORMAL;
            baseline <= 0;
        end else if (valid) begin
            previous <= sample;
            have_previous <= 1;
            history <= (history << 1) | {{(WINDOW-1){1'b0}}, hit};
            count <= next_count;
            baseline <= hit;

            if (next_count >= HIT_LIMIT) begin
                state <= ARC;
                event_confirmed <= 1;
            end else if (next_count != 0) begin
                state <= SUSPICIOUS;
            end else begin
                state <= (count != 0 && !event_confirmed) ? SWITCHING : NORMAL;
                event_confirmed <= 0;
            end
        end
    end
endmodule
