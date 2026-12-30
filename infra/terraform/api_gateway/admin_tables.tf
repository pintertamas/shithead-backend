# The admin's table settings: PUT /admin/tables. Served by the game API Lambda, like the other admin routes, which also
# checks the game-admin group. Players read the settings with GET /profile.

# ── /admin/tables ─────────────────────────────────────────────────────────────

resource "aws_api_gateway_resource" "admin_tables" {
  rest_api_id = aws_api_gateway_rest_api.game_api.id
  parent_id   = aws_api_gateway_resource.admin.id
  path_part   = "tables"
}

resource "aws_api_gateway_method" "put_admin_tables" {
  rest_api_id   = aws_api_gateway_rest_api.game_api.id
  resource_id   = aws_api_gateway_resource.admin_tables.id
  http_method   = "PUT"
  authorization = "COGNITO_USER_POOLS"
  authorizer_id = var.cognito_authorizer_id
}

resource "aws_api_gateway_integration" "put_admin_tables" {
  rest_api_id             = aws_api_gateway_rest_api.game_api.id
  resource_id             = aws_api_gateway_resource.admin_tables.id
  http_method             = aws_api_gateway_method.put_admin_tables.http_method
  integration_http_method = "POST"
  type                    = "AWS_PROXY"
  uri                     = "arn:aws:apigateway:${var.aws_region}:lambda:path/2015-03-31/functions/${var.account_management_invoke_arn}/invocations"
}

# ── CORS preflight (MOCK) ─────────────────────────────────────────────────────

resource "aws_api_gateway_method" "options_admin_tables" {
  rest_api_id   = aws_api_gateway_rest_api.game_api.id
  resource_id   = aws_api_gateway_resource.admin_tables.id
  http_method   = "OPTIONS"
  authorization = "NONE"
}

resource "aws_api_gateway_integration" "options_admin_tables" {
  rest_api_id       = aws_api_gateway_rest_api.game_api.id
  resource_id       = aws_api_gateway_resource.admin_tables.id
  http_method       = aws_api_gateway_method.options_admin_tables.http_method
  type              = "MOCK"
  request_templates = { "application/json" = "{\"statusCode\": 200}" }
}

resource "aws_api_gateway_method_response" "options_admin_tables" {
  rest_api_id = aws_api_gateway_rest_api.game_api.id
  resource_id = aws_api_gateway_resource.admin_tables.id
  http_method = aws_api_gateway_method.options_admin_tables.http_method
  status_code = "200"
  response_parameters = {
    "method.response.header.Access-Control-Allow-Headers" = true
    "method.response.header.Access-Control-Allow-Methods" = true
    "method.response.header.Access-Control-Allow-Origin"  = true
  }
}

resource "aws_api_gateway_integration_response" "options_admin_tables" {
  rest_api_id = aws_api_gateway_rest_api.game_api.id
  resource_id = aws_api_gateway_resource.admin_tables.id
  http_method = aws_api_gateway_method.options_admin_tables.http_method
  status_code = aws_api_gateway_method_response.options_admin_tables.status_code
  response_parameters = {
    "method.response.header.Access-Control-Allow-Headers" = "'Content-Type,Authorization'"
    "method.response.header.Access-Control-Allow-Methods" = "'PUT,OPTIONS'"
    "method.response.header.Access-Control-Allow-Origin"  = "'*'"
  }
}
