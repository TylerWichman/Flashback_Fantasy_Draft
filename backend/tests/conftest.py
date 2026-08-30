from app.models import Player, Position


def make_player(player_id: str, position: Position, adp: float = 100.0, team: str = "XXX") -> Player:
    return Player(player_id=player_id, name=player_id, position=position, team=team, adp=adp)
