module display_controller(
    input wire [1:0] state,
    output reg [6:0] seg,
    output wire [3:0] an,
    output wire dp
);
    assign an = 4'b1110;
    assign dp = 1'b1;

    always @* begin
        case (state)
            2'd0: seg = 7'b1000000;
            2'd1: seg = 7'b1111001;
            2'd2: seg = 7'b0100100;
            2'd3: seg = 7'b0110000;
            default: seg = 7'b1111111;
        endcase
    end
endmodule
