from flask import Flask, render_template, jsonify, request, send_from_directory
import os
from pricing_simulation import Simulation

app = Flask(__name__, 
            static_folder="static", 
            template_folder="templates")

# Global in-memory storage for the active simulation
current_sim = None
sim_params = {}

@app.route("/")
def index():
    return render_template("index.html")

@app.route("/api/init", methods=["POST"])
def init_simulation():
    global current_sim, sim_params
    data = request.json or {}
    
    # Extract configs or use defaults
    agent_configs = data.get("agents", [
        {"type": "constant", "id": "Fixed-Price", "price": 25.0, "cost": 10.0, "min_price": 5.0, "max_price": 50.0},
        {"type": "competitor_matching", "id": "Competitor-Undercut", "undercut_pct": 0.05, "cost": 10.0, "min_price": 5.0, "max_price": 50.0},
        {"type": "markdown", "id": "Markdown-Heuristic", "cost": 10.0, "min_price": 5.0, "max_price": 50.0},
        {"type": "thompson_sampling", "id": "Thompson-Bandit", "cost": 10.0, "min_price": 5.0, "max_price": 50.0},
        {"type": "linear_regression", "id": "ML-OLS", "cost": 10.0, "min_price": 5.0, "max_price": 50.0},
        {"type": "q_learning", "id": "RL-Q-Learning", "cost": 10.0, "min_price": 5.0, "max_price": 50.0, "learning_rate": 0.3, "epsilon": 0.5}
    ])
    
    market_config = data.get("market", {
        "market_type": "oligopoly",
        "base_demand": 60.0,
        "price_sensitivity": 1.2,
        "noise_std": 3.0,
        "buyer_model": "linear"
    })
    
    total_rounds = int(data.get("total_rounds", 100))
    initial_inventory = int(data.get("initial_inventory", 100))
    
    # Store parameters
    sim_params = {
        "agents": agent_configs,
        "market": market_config,
        "total_rounds": total_rounds,
        "initial_inventory": initial_inventory
    }
    
    current_sim = Simulation(
        agent_configs=agent_configs,
        market_config=market_config,
        total_rounds=total_rounds,
        initial_inventory=initial_inventory
    )
    
    return jsonify({
        "status": "initialized",
        "total_rounds": total_rounds,
        "initial_inventory": initial_inventory,
        "agents": [a_id for a_id in current_sim.agents.keys()]
    })

@app.route("/api/step", methods=["POST"])
def step_simulation():
    global current_sim
    if not current_sim:
        return jsonify({"error": "Simulation not initialized"}), 400
        
    step_res = current_sim.step()
    if step_res is None:
        return jsonify({"status": "completed", "message": "Simulation reached maximum rounds"})
        
    # Build aggregate stats for the UI
    agent_stats = {}
    for agent_id, agent in current_sim.agents.items():
        agent_stats[agent_id] = {
            "cumulative_profit": agent.get_total_profit(),
            "cumulative_revenue": agent.get_total_revenue(),
            "current_inventory": current_sim.inventories[agent_id],
            "price_history": agent.price_history,
            "profit_history": agent.profit_history,
            "demand_history": agent.demand_history
        }
        
    return jsonify({
        "status": "running",
        "round": current_sim.current_round,
        "total_rounds": current_sim.total_rounds,
        "step_results": step_res,
        "agent_stats": agent_stats
    })

@app.route("/api/run", methods=["POST"])
def run_simulation():
    global current_sim
    if not current_sim:
        return jsonify({"error": "Simulation not initialized"}), 400
        
    current_sim.run_all()
    
    # Build aggregate stats
    agent_stats = {}
    for agent_id, agent in current_sim.agents.items():
        agent_stats[agent_id] = {
            "cumulative_profit": agent.get_total_profit(),
            "cumulative_revenue": agent.get_total_revenue(),
            "current_inventory": current_sim.inventories[agent_id],
            "price_history": agent.price_history,
            "profit_history": agent.profit_history,
            "demand_history": agent.demand_history
        }
        
    return jsonify({
        "status": "completed",
        "round": current_sim.current_round,
        "total_rounds": current_sim.total_rounds,
        "history": current_sim.history,
        "agent_stats": agent_stats
    })

@app.route("/api/reset", methods=["POST"])
def reset_simulation():
    global current_sim, sim_params
    if not sim_params:
        return jsonify({"error": "No active simulation parameters found to reset"}), 400
        
    current_sim = Simulation(
        agent_configs=sim_params["agents"],
        market_config=sim_params["market"],
        total_rounds=sim_params["total_rounds"],
        initial_inventory=sim_params["initial_inventory"]
    )
    
    return jsonify({
        "status": "reset",
        "total_rounds": current_sim.total_rounds,
        "initial_inventory": current_sim.initial_inventory,
        "agents": [a_id for a_id in current_sim.agents.keys()]
    })

if __name__ == "__main__":
    app.run(debug=True, port=5000)
