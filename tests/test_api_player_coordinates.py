import importlib
import json
import sys
from copy import deepcopy
from types import SimpleNamespace
from unittest.mock import patch

import pytest
from django.apps import AppConfig, apps
from django.test import RequestFactory


@pytest.fixture(scope="module")
def player_api():
    # Load the models without running ApiConfig.ready() against Redis and the DB.
    from rcon import barricade  # noqa: F401 - initializes Django settings
    from rconweb import api

    with pytest.MonkeyPatch.context() as monkeypatch:
        monkeypatch.setitem(
            sys.modules,
            "rconweb.settings",
            SimpleNamespace(SECRET_KEY="test", TAG_VERSION="test"),
        )
        apps.populate(
            [
                "django.contrib.contenttypes",
                "django.contrib.auth",
                AppConfig("rconweb.api", api),
            ]
        )
        from rconweb.api import auth

        # Other view tests import this module with authentication stubbed out.
        monkeypatch.delitem(sys.modules, "rconweb.api.views", raising=False)
        yield auth, importlib.import_module("rconweb.api.views")


@pytest.mark.parametrize(
    "command_name",
    ["get_detailed_player_info", "get_detailed_players", "get_team_view"],
)
@pytest.mark.parametrize(
    "authorization,expected_status,show_coordinates",
    [
        (None, 200, False),
        ("Bearer invalid", 200, False),
        ("Bearer valid", 200, True),
        ("Bearer restricted", 403, False),
    ],
)
def test_player_coordinates_require_api_key_and_permission(
    player_api, command_name, authorization, expected_status, show_coordinates
):
    from django.contrib.auth.models import AnonymousUser, User

    from rconweb.api import decorators

    auth, views = player_api
    request = RequestFactory().get(f"/api/{command_name}")
    if authorization:
        request.META["HTTP_AUTHORIZATION"] = authorization
    # An invalid key falls back to the existing, privileged browser session.
    request.user = (
        AnonymousUser() if authorization == "Bearer valid" else User(is_superuser=True)
    )

    def lookup_key(*, api_key):
        if api_key not in {"valid", "restricted"}:
            raise auth.DjangoAPIKey.DoesNotExist
        user = User(is_superuser=api_key == "valid")
        if api_key == "restricted":
            user.has_perms = lambda perms: False
        return auth.DjangoAPIKey(user=user)

    player = {"player_id": "player-1", "name": "Alice"}
    results = {
        "get_detailed_player_info": player,
        "get_detailed_players": {"players": {"player-1": player}, "fail_count": 0},
        "get_team_view": {
            "allies": {
                "squads": {"Able": {"players": [player]}},
                "commander": player,
            },
            "axis": {"squads": {}, "commander": None},
            "fail_count": 0,
        },
    }
    internal_result = results[command_name]
    without_coordinates = deepcopy(internal_result)
    player["world_position"] = {"x": 1.0, "y": 2.0, "z": 3.0}
    original = deepcopy(internal_result)

    def get_data():
        return internal_result

    with (
        patch.object(auth, "make_password", side_effect=lambda key, salt: key),
        patch.object(auth.DjangoAPIKey.objects, "get", side_effect=lookup_key),
        patch.dict(decorators.ENDPOINT_HTTP_METHODS),
        patch.dict(decorators.ENDPOINT_PERMISSIONS_LOOKUP),
        patch.object(
            views.RconServerSettingsUserConfig,
            "load_from_db",
            return_value=SimpleNamespace(broadcast_unbans=False),
        ),
    ):
        permissions = views.ENDPOINT_PERMISSIONS[getattr(views.rcon_api, command_name)]
        endpoint = views.expose_api_endpoint(
            get_data, command_name, permissions, {get_data: ["GET"]}
        )
        response = endpoint(request)

    assert response.status_code == expected_status
    assert internal_result == original
    exposed = json.loads(response.content)["result"]
    if expected_status == 403:
        assert exposed is None
    else:
        assert exposed == (original if show_coordinates else without_coordinates)
